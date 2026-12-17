import test from "node:test";
import assert from "node:assert/strict";
import { preview, totals, byFrequency, series } from "../src/domain/preview.ts";
import { execFileSync } from "node:child_process";

function backup() {
  const p = {
    gameRefId: 8,
    playerScores: [{ playerRefId: 4, winner: true }],
    playDate: "2025-01-03",
    durationMin: 10,
  };
  return {
    userInfo: { meRefId: 4 },
    games: [{ id: 8, name: "A" }],
    players: [{ id: 4, name: "B" }],
    plays: [
      p,
      { ...p, playDate: "2024-12-01", durationMin: 0 },
      { ...p, ignored: true },
    ],
  };
}

test("preview resolves local ids, excludes ignored plays and deduplicates titles", () => {
  const lib = preview(JSON.stringify(backup()));
  assert.equal(lib.me.name, "B");
  assert.deepEqual(totals(lib.plays), {
    games: 1,
    players: 1,
    minutes: 10,
    plays: 2,
  });
  assert.equal(lib.plays[0].winners[0].name, "B");
  assert.equal(byFrequency(lib.plays, (p) => [p.game, p.game])[0].count, 2);
  const trend = series(lib.plays, "All time");
  assert.deepEqual(trend.labels, ["2024", "2025"]);
  assert.deepEqual(
    trend.values.map((v) => v.minutes),
    [0, 10],
  );
  assert.equal(series([lib.plays[0]], "2025").values[0].plays, 1);
});

test("incompatible previews fail before replacing the current view", () => {
  for (const patch of [
    (x) => (x.plays = []),
    (x) => (x.players = []),
    (x) => x.games.push(x.games[0]),
    (x) => (x.plays[0].playDate = "2024-02-31"),
    (x) => (x.plays[0].durationMin = -1),
  ]) {
    const data = backup();
    patch(data);
    assert.throws(() => preview(JSON.stringify(data)));
  }
  assert.throws(() => preview("{}"));
});

test("database connection safely encodes password delimiters", () => {
  const password = "p@ss#/%?#:";
  const url = new URL(
    execFileSync(process.execPath, ["scripts/database-url.mjs"], {
      env: {
        POSTGRES_USER: "bgstats",
        POSTGRES_PASSWORD: password,
        POSTGRES_DB: "games",
      },
    })
      .toString()
      .trim(),
  );
  assert.equal(url.host, "db:5432");
  assert.equal(decodeURIComponent(url.password), password);
  assert.equal(url.pathname, "/games");
});
