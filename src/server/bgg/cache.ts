import type { PrismaClient, Prisma } from "@prisma/client";
import {
  factsSchema,
  validId,
  type Candidate,
  type CatalogRecord,
} from "../../domain/catalog.ts";
import type { Community, RankStatus } from "../../domain/rankings.ts";
import {
  allowed,
  batchSize,
  hotList,
  lookupMany,
  type Access,
  type Result,
} from "./provider.ts";

// Live access needs BGG_ENABLED=true and the token of the registered
// application. The token stays on the server.
export function access(env: NodeJS.ProcessEnv = process.env): Access {
  return { enabled: env.BGG_ENABLED === "true", token: env.BGG_API_TOKEN };
}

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
// Buy ideas: the best ranked base games in the rank file that the library
// does not hold. Without a rank file there are no candidates.
export const candidateLimit = 300;
async function candidateRows(tx: Prisma.TransactionClient, library: number[]) {
  return tx.bggRanking.findMany({
    where: { rank: { not: null }, expansion: false, bggId: { notIn: library } },
    orderBy: [{ rank: "asc" }, { bggId: "asc" }],
    take: candidateLimit,
  });
}
const libraryIds = async (tx: Prisma.TransactionClient) => [
  ...new Set((await linkedGames(tx)).map((g) => g.id).filter(validId)),
];
export async function candidateIds(tx: Prisma.TransactionClient) {
  return (await candidateRows(tx, await libraryIds(tx))).map((r) => r.bggId);
}
const hotRows = (tx: Prisma.TransactionClient, library: number[]) =>
  tx.bggHot.findMany({
    where: { bggId: { notIn: library } },
    orderBy: { position: "asc" },
  });
// Every ID that the queue can request and publish.
async function eligibleIds(tx: Prisma.TransactionClient) {
  const library = await libraryIds(tx);
  return [
    ...new Set([
      ...library,
      ...(await candidateRows(tx, library)).map((r) => r.bggId),
      ...(await hotRows(tx, library)).map((r) => r.bggId),
    ]),
  ];
}
export async function candidates(
  tx: Prisma.TransactionClient,
  showFacts: boolean,
  now: Date,
): Promise<Candidate[]> {
  const library = await libraryIds(tx);
  const top = await candidateRows(tx, library),
    hot = await hotRows(tx, library);
  const topIds = new Set(top.map((r) => r.bggId));
  // The rank file can also have the games of the hot list.
  const others = hot.map((h) => h.bggId).filter((id) => !topIds.has(id));
  const ranked = new Map(
    [
      ...top,
      ...(others.length
        ? await tx.bggRanking.findMany({ where: { bggId: { in: others } } })
        : []),
    ].map((r) => [r.bggId, r]),
  );
  const position = new Map(hot.map((h) => [h.bggId, h.position]));
  const rows = [
    ...top.map((r) => ({ bggId: r.bggId, name: r.name, year: r.year })),
    ...hot.filter((h) => !topIds.has(h.bggId)),
  ];
  const entries =
    showFacts && rows.length
      ? await tx.bggCache.findMany({
          where: {
            bggId: { in: rows.map((r) => r.bggId) },
            expiresAt: { gt: now },
            observedAt: { not: null },
          },
        })
      : [];
  const cache = new Map(entries.map((e) => [e.bggId, e.facts]));
  return rows.map((r) => {
    const facts = factsSchema.safeParse(cache.get(r.bggId));
    // The long texts are not necessary for a suggestion.
    const short = facts.success
      ? { ...facts.data, description: undefined, expansions: undefined }
      : undefined;
    const file = ranked.get(r.bggId);
    return {
      id: r.bggId,
      name: r.name,
      year: r.year ?? undefined,
      rank: file?.rank ?? undefined,
      top: topIds.has(r.bggId) || undefined,
      hot: position.get(r.bggId),
      average: file?.average ?? undefined,
      ...(short ? { facts: short } : {}),
    };
  });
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
  // A delay puts work behind the IDs that are queued now.
  async enqueue(ids: number[], manual = false, delayMs = 0) {
    if (!allowed(this.policy.access) || this.paused) return 0;
    const keys = [...new Set(ids.filter(validId))];
    if (!keys.length) return 0;
    const current = new Date(),
      now = new Date(current.getTime() + delayMs);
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
          ...(manual ? {} : { state: "ready", expiresAt: { lte: current } }),
        },
        data: { state: "queued", nextAttempt: now, attempts: 0 },
      }),
    ]);
    return added.count + reset.count;
  }
  // Get the BGG hot list when the stored list is older than 12 hours, then
  // queue its games behind the other work. One attempt for each 12 hours.
  private hotChecked = 0;
  private async hot() {
    const age = 12 * 3600000,
      started = Date.now();
    if (
      !allowed(this.policy.access) ||
      this.paused ||
      started - this.hotChecked < age
    )
      return;
    const newest = await this.db.bggHot.findFirst({
      orderBy: { observedAt: "desc" },
    });
    if (newest && started - newest.observedAt.getTime() < age) return;
    const wait = this.next - started;
    if (wait > 120000) return;
    if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));
    this.hotChecked = Date.now();
    const list = await hotList(this.policy.access, this.policy.transport);
    const guidance = "retryAfter" in list ? list.retryAfter : undefined;
    this.next = Date.now() + Math.max(this.policy.spacingMs, guidance ?? 0);
    this.paused = list.state === "authorization";
    if (list.state !== "ready" || !list.games.length) return;
    const observedAt = new Date();
    await this.db.$transaction([
      this.db.bggHot.deleteMany(),
      this.db.bggHot.createMany({
        data: list.games.map(({ id, position, name, year }) => ({
          bggId: id,
          position,
          name,
          year,
          observedAt,
        })),
      }),
    ]);
    await this.enqueue(
      list.games.map((g) => g.id),
      false,
      2000,
    );
  }
  drain(revision: number) {
    // A replacement may enqueue new work while a previous lookup is in flight.
    const run = this.running
      .then(() => this.hot().catch(() => {}))
      .then(() => this.process(revision));
    this.running = run.catch(() => {});
    return run;
  }
  private async process(revision: number) {
    if (!allowed(this.policy.access)) return;
    while (!this.paused) {
      const due = await this.db.$transaction(
        async (tx) => {
          if (
            (await tx.libraryState.findUniqueOrThrow({ where: { id: 1 } }))
              .revision !== revision
          )
            return;
          return tx.bggCache.findMany({
            where: {
              bggId: { in: await eligibleIds(tx) },
              nextAttempt: { not: null },
            },
            orderBy: [{ nextAttempt: "asc" }, { bggId: "asc" }],
            take: batchSize,
          });
        },
        { isolationLevel: "RepeatableRead" },
      );
      if (!due?.[0]?.nextAttempt) return;
      const wait =
        Math.max(this.next, due[0].nextAttempt.getTime()) - Date.now();
      if (wait > 0) {
        if (wait > 120000) return;
        await new Promise((resolve) => setTimeout(resolve, wait));
        continue;
      }
      const started = Date.now();
      const rows = due.filter((r) => r.nextAttempt!.getTime() <= started);
      const batch = await lookupMany(
        rows.map((r) => r.bggId),
        this.policy.access,
        this.policy.transport,
      );
      const now = new Date();
      const guidance = "retryAfter" in batch ? batch.retryAfter : undefined;
      this.next =
        now.getTime() + Math.max(this.policy.spacingMs, guidance ?? 0);
      this.paused = batch.state === "authorization";
      await this.db.$transaction(async (tx) => {
        const [current] = await tx.$queryRaw<
          { revision: number }[]
        >`SELECT revision FROM "LibraryState" WHERE id=1 FOR UPDATE`;
        if (current.revision !== revision) return;
        const eligible = new Set(await eligibleIds(tx));
        for (const row of rows) {
          const id = row.bggId;
          if (!eligible.has(id)) continue;
          // An ID that BGG leaves out of a good reply is unknown to BGG.
          const result: Result =
            batch.state === "ready"
              ? (batch.entries.get(id) ?? { state: "unavailable" })
              : batch;
          const attempts = row.attempts + 1;
          const delay = retryDelay(result, attempts);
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
        }
      });
    }
  }
}
