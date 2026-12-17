import test from "node:test";
import assert from "node:assert/strict";
import { fixture } from "./backup.mjs";
import { normalize, InvalidBackup } from "../src/domain/import.ts";

function parse(update = () => {}) {
  const b = fixture();
  update(b);
  return normalize(JSON.stringify(b));
}

test("decodes copy metadata, dual flags, identities, expansion links and round scores", () => {
  const data = parse();
  assert.deepEqual(data.summary.warnings, []);
  assert.equal(data.meId, 3);
  assert.equal(data.copies[0].price, "7.25");
  assert.equal(data.games[0].baseGame && data.games[0].expansion, true);
  assert.equal(data.players[1].npc, true);
  assert.equal(data.plays[0].copyUuid, data.copies[0].uuid);
  assert.equal(data.expansions[0].gameId, 5);
  assert.equal(data.rows[0].section, "rounds");
  assert.deepEqual(
    data.cells.map((c) => [c.resultPosition, c.score]),
    [
      [0, "0"],
      [1, "2.5"],
    ],
  );
  assert.equal(data.results[0].seat, null);
  assert.equal(data.results[0].score, "0");
});

test("incomplete optional data stays unknown and is reported", () => {
  const data = parse((b) => {
    const p = b.plays[0];
    p.durationMin = 0;
    p.locationRefId = 70;
    p.playerScores[0].score = "";
    p.playerScores[1].score = null;
    p.scoresheet = JSON.stringify({
      groups: [{ rows: [{ scores: { unknown: "12" } }] }],
    });
    b.games[0].copies[0].metaData = "bad";
    b.userInfo.meRefId = 123;
  });
  assert.equal(data.plays[0].minutes, null);
  assert.equal(data.plays[0].locationId, null);
  assert.equal(data.meId, null);
  assert.equal(data.copies[0].price, null);
  assert.deepEqual(
    data.results.map((r) => r.score),
    [null, null],
  );
  assert.equal(data.cells[0].resultPosition, null);
  assert.equal(data.cells[0].score, "12");
  assert.ok(data.summary.warnings.length >= 4);
  assert.equal(
    parse((b) => (b.plays[0].scoresheet = "not json")).sheets.length,
    0,
  );
  assert.equal(
    parse((b) => (b.plays[0].scoresheet = '{"groups":[]}')).sheets.length,
    1,
  );
});

test("duplicate keys, dangling core references, invalid timestamps and oversized nesting are rejected", () => {
  for (const patch of [
    (b) => (b.games[0].id = b.games[1].id),
    (b) => (b.games[0].uuid = b.games[1].uuid),
    (b) => b.plays.push(b.plays[0]),
    (b) => (b.players = []),
    (b) => (b.games = []),
    (b) => delete b.locations,
    (b) => (b.plays[0].expansionPlays[0].gameRefId = 999),
    (b) => (b.plays[0].playDate = "2024-04-31"),
    (b) => (b.plays[0].playDate = "2024-04-30 99:00:00"),
    (b) => (b.games[0].metaData = "[".repeat(50) + "]".repeat(50)),
  ])
    assert.throws(() => parse(patch), InvalidBackup);
  assert.throws(() => normalize("{bad"), InvalidBackup);
});

test("unknown challenge data survives without affecting analytics or retaining device details", () => {
  const data = parse((b) => {
    b.userInfo.device = "hidden";
    b.challenges.push({ example: true });
    b.plays[0].ignored = true;
  });
  assert.deepEqual(data.extras.challenges, [{ example: true }]);
  assert.equal(JSON.stringify(data).includes("hidden"), false);
  assert.equal(data.summary.active, 0);
});
