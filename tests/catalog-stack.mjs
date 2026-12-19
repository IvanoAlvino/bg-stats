import assert from "node:assert/strict";
import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { CatalogQueue, catalogRecords } from "../src/server/bgg/cache.ts";
import { config, response } from "./catalog-fixture.mjs";

// Called only from the isolated import test with two mapped games.
// Replace while the final request is in flight, then check its publication.
export async function checkQueue(connectionString, replace) {
  const db = new PrismaClient({ adapter: new PrismaPg({ connectionString }) });
  try {
    const seen = [];
    let respond = () => response();
    const queue = new CatalogQueue(db, {
      access: config,
      ttlMs: 60000,
      spacingMs: 1,
      transport: async (url) => {
        seen.push(new URL(url).searchParams.get("id"));
        return respond();
      },
    });
    const snapshot = (date = new Date()) =>
      db.$transaction((tx) => catalogRecords(tx, true, date));
    const first = async (date) =>
      (await snapshot(date)).find((r) => r.id === 42);
    assert.equal(await queue.enqueue([42, 42, 43, 0]), 2);
    assert.equal(await queue.enqueue([42]), 0);
    await Promise.all([queue.drain(1), queue.drain(1)]);
    // One request for both IDs. The reply holds 42 only.
    assert.deepEqual(seen, ["42,43"]);
    const good = await first();
    assert.equal(good.facts.rating, 7.5);
    assert.equal(good.ranks[0].observedAt, good.observedAt);
    assert.equal(
      (await snapshot()).find((r) => r.id === 43).state,
      "unavailable",
    );
    const expired = await first(new Date(Date.now() + 65000));
    assert.equal(expired.state, "stale");
    assert.equal(expired.facts, undefined);
    assert.equal(expired.ranks, undefined);
    assert.equal(await queue.enqueue([42]), 0);
    respond = () => response("<items>");
    assert.equal(await queue.enqueue([42], true), 1);
    await queue.drain(1);
    assert.deepEqual(await first(), { ...good, state: "failed" });
    let outcomes;
    respond = async () => {
      outcomes = await replace();
      return response();
    };
    await queue.enqueue([42], true);
    await queue.drain(1);
    assert.ok(outcomes, "the replacement ran during lookup");
    assert.equal(await db.bggRank.count(), 1);
    assert.equal((await first()).observedAt, good.observedAt);
    assert.equal((await first()).state, "queued");
    respond = () => new Response(null, { status: 401 });
    await queue.enqueue([43], true);
    await queue.drain(2);
    assert.equal((await first()).state, "authorization");
    assert.deepEqual(seen, ["42,43", "42", "42", "42,43"]);
    return outcomes;
  } finally {
    await db.$disconnect();
  }
}
