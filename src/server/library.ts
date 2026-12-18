import { createHash, randomBytes } from "node:crypto";
import type { Prisma } from "@prisma/client";
import { database } from "./db";
import type { LastImport, Normalized, Summary, Review } from "@/domain/import";
import type { Library } from "@/domain/preview";

type Tx = Prisma.TransactionClient;
export class StalePreview extends Error {}
export const hash = (value: string | Uint8Array) =>
  createHash("sha256").update(value).digest("hex");

async function state(tx: Tx) {
  return tx.libraryState.findUniqueOrThrow({
    where: { id: 1 },
    select: { revision: true, importedAt: true, summary: true, meId: true },
  });
}
function describe(s: Awaited<ReturnType<typeof state>>): LastImport | null {
  return s.importedAt
    ? {
        revision: s.revision,
        importedAt: s.importedAt.toISOString(),
        summary: s.summary as Summary,
      }
    : null;
}
export async function lastImport() {
  return describe(await state(database()));
}

export async function savedLibrary(): Promise<{
  library: Library;
  info: LastImport;
} | null> {
  return database().$transaction(
    async (tx) => {
      const s = await state(tx);
      const info = describe(s);
      if (!info) return null;
      const person = { id: true, name: true, uuid: true };
      const me =
        s.meId === null
          ? null
          : await tx.player.findUnique({
              where: { id: s.meId },
              select: person,
            });
      const plays = await tx.play.findMany({
        where: { ignored: false },
        orderBy: [{ playedAt: "desc" }, { uuid: "asc" }],
        select: {
          playedAt: true,
          minutes: true,
          game: { select: { ...person, cooperative: true } },
          teams: true,
          location: { select: person },
          results: {
            orderBy: { position: "asc" },
            select: {
              winner: true,
              npc: true,
              player: { select: { ...person, npc: true } },
            },
          },
        },
      });
      return {
        info,
        library: {
          sample: false,
          games: await tx.game.findMany({ select: person }),
          locations: await tx.location.findMany({ select: person }),
          players: await tx.player.findMany({
            where: { npc: false },
            select: person,
          }),
          me: me ?? undefined,
          plays: plays.map((p) => ({
            date: p.playedAt,
            minutes: p.minutes ?? 0,
            game: { id: p.game.id, name: p.game.name, uuid: p.game.uuid },
            coop: !!p.game.cooperative,
            place: p.location ?? undefined,
            teams: p.teams ?? false,
            players: p.results
              .filter((r) => !r.npc && !r.player.npc)
              .map((r) => r.player),
            winners: p.results.filter((r) => r.winner).map((r) => r.player),
          })),
        },
      };
    },
    { isolationLevel: "RepeatableRead", timeout: 30000 },
  );
}

type Identity = { uuid: string };
function missing(existing: Identity[], incoming: Identity[]) {
  const ids = new Set(incoming.map((x) => x.uuid));
  return existing.filter((x) => !ids.has(x.uuid)).length;
}
export async function review(
  data: Normalized,
  fileHash: string,
): Promise<Review> {
  const token = randomBytes(32).toString("hex");
  return database().$transaction(
    async (tx) => {
      const s = await state(tx);
      const current = describe(s);
      const ids = { select: { uuid: true } };
      const removed = {
        games: missing(await tx.game.findMany(ids), data.games),
        players: missing(await tx.player.findMany(ids), data.players),
        locations: missing(await tx.location.findMany(ids), data.locations),
        plays: missing(await tx.play.findMany(ids), data.plays),
        copies: missing(await tx.gameCopy.findMany(ids), data.copies),
      };
      await tx.importPreview.deleteMany({
        where: { expiresAt: { lte: new Date() } },
      });
      await tx.importPreview.create({
        data: {
          tokenHash: hash(token),
          fileHash,
          revision: s.revision,
          expiresAt: new Date(Date.now() + 15 * 60 * 1000),
        },
      });
      const previous = current?.summary.exportedAt,
        next = data.summary.exportedAt;
      const older = !!(
        previous &&
        next &&
        new Date(next.replace(" ", "T")).getTime() <
          new Date(previous.replace(" ", "T")).getTime()
      );
      return { token, current, summary: data.summary, removed, older };
    },
    { isolationLevel: "RepeatableRead", timeout: 30000 },
  );
}

async function insert<T>(
  items: T[],
  write: (items: T[]) => Promise<{ count: number }>,
) {
  for (let i = 0; i < items.length; i += 500) {
    const batch = items.slice(i, i + 500);
    if ((await write(batch)).count !== batch.length)
      throw Error("Incomplete batch");
  }
}

export function replace(data: Normalized, fileHash: string, token: string) {
  return database().$transaction(
    async (tx) => {
      // Serialize writers before checking a one-time token. Concurrent readers retain their snapshot.
      await tx.$queryRaw`SELECT id FROM "LibraryState" WHERE id=1 FOR UPDATE`;
      const s = await state(tx);
      const claim = await tx.importPreview.deleteMany({
        where: {
          tokenHash: hash(token),
          fileHash,
          revision: s.revision,
          expiresAt: { gt: new Date() },
        },
      });
      if (claim.count !== 1) throw new StalePreview();

      // Results, sheets, cells and expansion links cascade from plays. Copies cascade from games.
      await tx.play.deleteMany();
      await tx.game.deleteMany();
      await tx.location.deleteMany();
      await tx.player.deleteMany();
      await insert(data.games, (d) => tx.game.createMany({ data: d }));
      await insert(data.copies, (d) => tx.gameCopy.createMany({ data: d }));
      await insert(data.players, (d) => tx.player.createMany({ data: d }));
      await insert(data.locations, (d) => tx.location.createMany({ data: d }));
      await insert(data.plays, (d) => tx.play.createMany({ data: d }));
      await insert(data.results, (d) => tx.playResult.createMany({ data: d }));
      await insert(data.expansions, (d) =>
        tx.expansionUse.createMany({ data: d }),
      );
      await insert(data.sheets, (d) => tx.scoreSheet.createMany({ data: d }));
      await insert(data.rows, (d) => tx.scoreRow.createMany({ data: d }));
      await insert(data.cells, (d) => tx.scoreCell.createMany({ data: d }));
      const updated = await tx.libraryState.update({
        where: { id: 1 },
        data: {
          revision: { increment: 1 },
          importedAt: new Date(),
          meId: data.meId,
          summary: data.summary,
          extras: data.extras,
        },
        select: { revision: true, importedAt: true, summary: true, meId: true },
      });
      return describe(updated);
    },
    { isolationLevel: "ReadCommitted", timeout: 90000, maxWait: 5000 },
  );
}
