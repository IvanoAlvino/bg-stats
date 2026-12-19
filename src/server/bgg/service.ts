import { after } from "next/server";
import { z } from "zod";
import { database } from "../db";
import { sameOrigin } from "../origin";
import { reply } from "../reply";
import {
  access,
  candidateIds,
  candidates,
  catalogRecords,
  CatalogQueue,
  rankStatus,
} from "./cache";
import { allowed } from "./provider";
import { validId } from "@/domain/catalog";
import type { Prisma } from "@prisma/client";

const base = z.strictObject({ revision: z.int32().positive() });
const mapping = base.extend({
  uuid: z.guid(),
  id: z.union([z.int32().positive(), z.null(), z.literal("reset")]),
});
const refresh = base.extend({ uuid: z.guid().optional() });
// One request for each 5 seconds, with at most 20 IDs. Facts stay 30 days.
const spacingMs = 5000,
  ttlMs = 30 * 86400000;
// Read the environment for each request, not when the build loads the module.
const live = () => allowed(access());
const runtime = globalThis as typeof globalThis & {
  bgQueue?: CatalogQueue;
  bgKick?: number;
};
class Conflict extends Error {}
async function check(tx: Prisma.TransactionClient, revision: number) {
  const [state] = await tx.$queryRaw<
    { revision: number }[]
  >`SELECT revision FROM "LibraryState" WHERE id=1 FOR UPDATE`;
  if (revision !== state.revision) throw new Conflict();
}
function failure(e: unknown) {
  return e instanceof Conflict
    ? reply({ error: "Library changed. Reload to continue." }, 409)
    : reply({ error: "Catalog unavailable." }, 503);
}
async function status(revision: number) {
  return database().$transaction(
    async (tx) => {
      const state = await tx.libraryState.findUniqueOrThrow({
        where: { id: 1 },
      });
      if (revision !== state.revision) throw new Conflict();
      const enabled = live(),
        now = new Date();
      return {
        enabled,
        records: await catalogRecords(tx, enabled, now),
        candidates: await candidates(tx, enabled, now),
        rankFile: await rankStatus(tx),
      };
    },
    { isolationLevel: "RepeatableRead" },
  );
}
export async function readCatalog(request: Request) {
  const query = base.safeParse({
    revision: Number(new URL(request.url).searchParams.get("revision")),
  });
  if (!query.success) return reply({ error: "Invalid revision." }, 400);
  try {
    const result = await status(query.data.revision);
    resume(query.data.revision);
    return reply(result);
  } catch (e) {
    return failure(e);
  }
}

function configuredQueue() {
  if (!live()) return;
  return (runtime.bgQueue ??= new CatalogQueue(database(), {
    access: access(),
    transport: fetch,
    spacingMs,
    ttlMs,
  }));
}

async function queueWork(revision: number, uuid?: string, manual = false) {
  const queue = configuredQueue();
  if (!queue) return;
  const { records } = await status(revision);
  const ids = records
    .filter((r) => !uuid || r.uuid === uuid)
    .map((r) => r.id)
    .filter(validId);
  if (uuid && !ids.length) throw new Conflict();
  let queued = await queue.enqueue(ids, manual);
  // Buy ideas come after the library and never refresh before they expire.
  if (!uuid)
    queued += await queue.enqueue(
      await database().$transaction((tx) => candidateIds(tx)),
      false,
      1000,
    );
  return { queue, queued };
}
export async function refreshCatalog(
  revision: number,
  uuid?: string,
  manual = false,
) {
  const work = await queueWork(revision, uuid, manual);
  if (!work) return;
  after(() => work.queue.drain(revision));
  return work.queued;
}
// Continue after a restart, a long retry delay or an expiry. A catalog read
// starts this at most one time in 10 minutes.
function resume(revision: number) {
  if (!live() || Date.now() - (runtime.bgKick ?? 0) < 600000) return;
  runtime.bgKick = Date.now();
  after(async () => {
    try {
      await (await queueWork(revision))?.queue.drain(revision);
    } catch {
      /* The next catalog read tries again. */
    }
  });
}
export async function editCatalog(
  request: Request,
  action: "match" | "refresh",
) {
  if (!sameOrigin(request)) return reply({ error: "Origin rejected." }, 403);
  if (request.headers.get("content-type")?.split(";")[0] !== "application/json")
    return reply({ error: "Expected JSON." }, 415);
  if (Number(request.headers.get("content-length") ?? Infinity) > 1024)
    return reply({ error: "Expected small request." }, 413);
  const body = await request.json().catch(() => null);
  try {
    if (action === "refresh") {
      const input = refresh.safeParse(body);
      if (!input.success) return reply({ error: "Invalid request." }, 422);
      const queued = await refreshCatalog(
        input.data.revision,
        input.data.uuid,
        true,
      );
      return queued === undefined
        ? reply({ error: "Live BGG access is disabled." }, 503)
        : reply({ queued }, 202);
    }
    const input = mapping.safeParse(body);
    if (!input.success) return reply({ error: "Invalid mapping." }, 422);
    const { revision, uuid: gameUuid, id } = input.data;
    await database().$transaction(async (tx) => {
      await check(tx, revision);
      if (
        !(await tx.game.findUnique({
          where: { uuid: gameUuid },
          select: { id: true },
        }))
      )
        throw new Conflict();
      if (id === "reset") await tx.bggMatch.deleteMany({ where: { gameUuid } });
      else
        await tx.bggMatch.upsert({
          where: { gameUuid },
          create: { gameUuid, bggId: id },
          update: { bggId: id },
        });
    });
    return reply(await status(revision));
  } catch (e) {
    return failure(e);
  }
}
