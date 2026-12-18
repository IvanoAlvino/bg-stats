import type { PrismaClient, Prisma } from "@prisma/client";
import {
  factsSchema,
  validId,
  type CatalogRecord,
} from "../../domain/catalog.ts";
import type { Community, RankStatus } from "../../domain/rankings.ts";
import { allowed, lookup, type Access, type Result } from "./provider.ts";

// A token or an environment flag alone cannot authorize remote requests.
// Activation requires a separate review of credentials, retention and pacing.
export const access: Access = { verified: false, enabled: false };

// Resolved BGG ID for each library game: a manual match wins over the import.
export async function linkedGames(tx: Prisma.TransactionClient) {
  const games = await tx.game.findMany({ select: { uuid: true, bggId: true } });
  const matches = new Map(
    (await tx.bggMatch.findMany()).map((m) => [m.gameUuid, m.bggId]),
  );
  const linked = games.map(({ uuid, bggId }) => {
    const manual = matches.has(uuid),
      id = manual ? matches.get(uuid) : bggId;
    return { uuid, manual, id: validId(id) ? id : null };
  });
  return linked;
}

const day = (d: Date) => d.toISOString().slice(0, 10);
async function communityData(tx: Prisma.TransactionClient, ids: number[]) {
  const [file, current, history] = await Promise.all([
    tx.bggRankFile.findUnique({ where: { id: 1 } }),
    ids.length ? tx.bggRanking.findMany({ where: { bggId: { in: ids } } }) : [],
    ids.length
      ? tx.bggRankHistory.findMany({
          where: { bggId: { in: ids } },
          orderBy: { observedOn: "asc" },
        })
      : [],
  ]);
  const trend = new Map<number, Community["history"]>();
  for (const h of history) {
    if (!trend.has(h.bggId)) trend.set(h.bggId, []);
    trend.get(h.bggId)!.push({
      observedOn: day(h.observedOn),
      rank: h.rank ?? undefined,
      average: h.average ?? undefined,
    });
  }
  const rankFile: RankStatus = file && {
    observedOn: day(file.observedOn),
    uploadedAt: file.uploadedAt.toISOString(),
    rows: file.rows,
    fileName: file.fileName,
  };
  const map = new Map<number, Community>();
  for (const r of current)
    map.set(r.bggId, {
      rank: r.rank ?? undefined,
      average: r.average ?? undefined,
      bayesAverage: r.bayesAverage ?? undefined,
      usersRated: r.usersRated,
      categories: (r.categories ?? {}) as Record<string, number>,
      observedOn: rankFile!.observedOn,
      history: trend.get(r.bggId) ?? [],
    });
  return { rankFile, map };
}

export async function catalogRecords(
  tx: Prisma.TransactionClient,
  showFacts: boolean,
  now: Date,
) {
  const linked = await linkedGames(tx);
  const ids = [...new Set(linked.map((g) => g.id).filter(validId))];
  const { map } = await communityData(tx, ids);
  const entries =
    showFacts && ids.length
      ? await tx.bggCache.findMany({
          where: { bggId: { in: ids } },
          include: { ranks: { orderBy: { observedAt: "desc" }, take: 30 } },
        })
      : [];
  const cache = new Map(entries.map((e) => [e.bggId, e]));
  const records = linked.map((plain): CatalogRecord => {
    const community = plain.id ? map.get(plain.id) : undefined;
    const item = community ? { ...plain, community } : plain;
    const e = item.id && cache.get(item.id);
    if (!e)
      return {
        ...item,
        state: !item.id ? "unmatched" : showFacts ? "missing" : "disabled",
      };
    if (!e.expiresAt || e.expiresAt <= now || !e.observedAt)
      return { ...item, state: e.state === "ready" ? "stale" : e.state };
    const facts = factsSchema.safeParse(e.facts);
    if (!facts.success) return { ...item, state: "invalid" };
    return {
      ...item,
      state: e.state,
      facts: facts.data,
      observedAt: e.observedAt.toISOString(),
      ranks: e.ranks.map((r) => ({
        category: r.category,
        rank: r.rank,
        observedAt: r.observedAt.toISOString(),
      })),
    };
  });
  return records;
}
export async function rankStatus(tx: Prisma.TransactionClient) {
  return (await communityData(tx, [])).rankFile;
}

export function retryDelay(
  result: Result,
  attempts: number,
  random = Math.random,
) {
  if (
    attempts >= 3 ||
    !(
      result.state === "pending" ||
      result.state === "throttled" ||
      result.state === "offline"
    )
  )
    return null;
  return Math.max(
    result.retryAfter ?? 0,
    Math.ceil(10_000 * 2 ** (attempts - 1) + random() * 2000),
  );
}
export type Policy = {
  access: Access;
  transport: typeof fetch;
  ttlMs: number;
  spacingMs: number;
};
// A single worker for the standalone deployment. Persist only public facts.
// Recheck the revision and the active mappings before each publication.
export class CatalogQueue {
  private running = Promise.resolve();
  private paused = false;
  private next = 0;
  private db: PrismaClient;
  private policy: Policy;
  constructor(db: PrismaClient, policy: Policy) {
    this.db = db;
    this.policy = policy;
  }
  async enqueue(ids: number[], manual = false) {
    if (!allowed(this.policy.access) || this.paused) return 0;
    const keys = [...new Set(ids.filter(validId))];
    if (!keys.length) return 0;
    const now = new Date();
    const [added, reset] = await this.db.$transaction([
      this.db.bggCache.createMany({
        data: keys.map((bggId) => ({
          bggId,
          state: "queued",
          nextAttempt: now,
        })),
        skipDuplicates: true,
      }),
      this.db.bggCache.updateMany({
        where: {
          bggId: { in: keys },
          nextAttempt: null,
          ...(manual ? {} : { state: "ready", expiresAt: { lte: now } }),
        },
        data: { state: "queued", nextAttempt: now, attempts: 0 },
      }),
    ]);
    return added.count + reset.count;
  }
  drain(revision: number) {
    // A replacement may enqueue new work while a previous lookup is in flight.
    const run = this.running.then(() => this.process(revision));
    this.running = run.catch(() => {});
    return run;
  }
  private async process(revision: number) {
    if (!allowed(this.policy.access)) return;
    while (!this.paused) {
      const snapshot = await this.db.$transaction(
        async (tx) => {
          if (
            (await tx.libraryState.findUniqueOrThrow({ where: { id: 1 } }))
              .revision !== revision
          )
            return;
          const ids = (await catalogRecords(tx, false, new Date()))
            .map((g) => g.id)
            .filter(validId);
          return tx.bggCache.findFirst({
            where: { bggId: { in: ids }, nextAttempt: { not: null } },
            orderBy: [{ nextAttempt: "asc" }, { bggId: "asc" }],
          });
        },
        { isolationLevel: "RepeatableRead" },
      );
      if (!snapshot?.nextAttempt) return;
      const wait =
        Math.max(this.next, snapshot.nextAttempt.getTime()) - Date.now();
      if (wait > 0) {
        if (wait > 120000) return;
        await new Promise((resolve) => setTimeout(resolve, wait));
        continue;
      }
      const id = snapshot.bggId;
      const result = await lookup(
        id,
        this.policy.access,
        this.policy.transport,
      );
      const now = new Date(),
        attempts = snapshot.attempts + 1;
      const delay = retryDelay(result, attempts);
      const guidance = "retryAfter" in result ? result.retryAfter : undefined;
      this.next =
        now.getTime() + Math.max(this.policy.spacingMs, guidance ?? 0);
      this.paused = result.state === "authorization";
      await this.db.$transaction(async (tx) => {
        const [current] = await tx.$queryRaw<
          { revision: number }[]
        >`SELECT revision FROM "LibraryState" WHERE id=1 FOR UPDATE`;
        if (
          current.revision !== revision ||
          !(await catalogRecords(tx, false, now)).some((g) => g.id === id)
        )
          return;
        const success = result.state === "ready";
        await tx.bggCache.update({
          where: { bggId: id },
          data: {
            state:
              delay === null &&
              !success &&
              result.state !== "unavailable" &&
              result.state !== "authorization"
                ? "failed"
                : result.state,
            attempts: success ? 0 : attempts,
            nextAttempt:
              delay === null ? null : new Date(now.getTime() + delay),
            ...(success
              ? {
                  facts: JSON.parse(JSON.stringify(result.facts)),
                  observedAt: now,
                  expiresAt: new Date(now.getTime() + this.policy.ttlMs),
                }
              : {}),
          },
        });
        if (success && result.ranks.length)
          await tx.bggRank.createMany({
            data: result.ranks.map((r) => ({
              ...r,
              bggId: id,
              observedAt: now,
            })),
            skipDuplicates: true,
          });
      });
    }
  }
}
