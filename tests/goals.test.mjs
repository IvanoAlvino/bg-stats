import test from "node:test";
import assert from "node:assert/strict";
import { achievements } from "../src/domain/achievements.ts";
import {
  goalSchema,
  gridSuggestions,
  orderedPlays,
  pastPeriods,
  periodFor,
  progress,
  storedGoals,
  template,
} from "../src/domain/goals.ts";
import { discover } from "../src/domain/discovery.ts";
import { emptyFilters } from "../src/domain/workspace.ts";

const id = (n) => "00000000-0000-4000-8000-" + String(n).padStart(12, "0");
const start = "2024-01-01";
const base = { ...template(id(1), start), name: "My challenge" };
const games = Array.from({ length: 12 }, (_, i) => ({
  id: i,
  uuid: id(i),
  name: "Board " + i,
  copies: [{ status: ["Owned"] }],
}));
const me = { id: 1, uuid: id(91) },
  pal = { id: 2, uuid: id(92) };
let n = 0;
const play = (game = games[0], date = start, patch = {}) => ({
  uuid: id(++n),
  game,
  date,
  minutes: 60,
  players: [me, pal],
  ...patch,
});
const run = (g, list, day = "2024-12-31") =>
  progress(g, orderedPlays(list), games, day);
const fixed = {
  ...base,
  kind: "Fixed grid",
  filters: { ...emptyFilters(), games: games.slice(0, 10).map((g) => g.uuid) },
};
test("fixed 10 × 10 requires all rows and only credits ten per title", () => {
  const plays = games.flatMap((g) =>
    Array.from({ length: g.id === 9 ? 9 : 14 }, () => play(g)),
  );
  const r = run(fixed, plays);
  assert.equal(r.count, 99);
  assert.equal(r.evidence.length, 99);
  assert.equal(r.remaining, 1);
  assert.equal(r.status, "Behind pace");
  assert.deepEqual([...gridSuggestions([r])], [[games[9].uuid, base.name]]);
  const full = run(fixed, [...plays, play(games[9])]);
  assert.equal(full.count, 100);
  assert.equal(full.status, "Complete");
  assert.equal(gridSuggestions([full]).size, 0);
});
test("dynamic ties use stable UUID after capping and recompute after removal", () => {
  const g = { ...base, amount: 2, perGame: 2 };
  const a = play(games[0]),
    b = play(games[1]),
    c = play(games[2]);
  const list = [c, c, b, b, a, a].map((p) => play(p.game));
  const r = run(g, [...list, play(games[2])]);
  assert.deepEqual(
    r.cells.map((c) => c.key),
    [id(0), id(1)],
  );
  assert.equal(r.evidence.length, 4);
  assert.equal(r.percent, 100);
  const missing = run(g, list.slice(2, 5));
  assert.equal(missing.count, 3);
  assert.equal(missing.percent, 75);
  assert.equal(missing.status, "Behind pace");
});
test("fixed games stay missing on ID reuse, exclude ignores and expansion-only usage", () => {
  const g = {
    ...fixed,
    amount: 1,
    filters: { ...fixed.filters, games: [games[0].uuid] },
  };
  const other = { ...games[0], uuid: id(99) };
  const rows = [
    play(other),
    play(games[1], start, { expansions: [games[0]] }),
    play(games[0], start, { ignored: true }),
  ];
  const result = progress(g, orderedPlays(rows), [other, games[1]], start);
  assert.equal(result.count, 0);
  assert.equal(result.cells[0].game, undefined);
  assert.equal(run(g, [play({ ...games[0], id: 99 })]).count, 1);
});
test("monthly and yearly boundaries include leap days and retain partial first period", () => {
  const g = { ...base, repeat: "Monthly", start: "2024-02-20" };
  assert.deepEqual(periodFor(g, "2024-02-21"), {
    start: g.start,
    end: "2024-02-29",
  });
  assert.deepEqual(periodFor(g, "2024-03-01"), {
    start: "2024-03-01",
    end: "2024-03-31",
  });
  assert.deepEqual(periodFor(base, "2025-01-01"), {
    start: "2025-01-01",
    end: "2025-12-31",
  });
  const plays = [
    "2024-02-18",
    "2024-02-29",
    "2024-03-01",
    "2024-03-31",
    "2024-05-01",
  ].map((d) => play(games[0], d));
  assert.equal(run(g, plays, "2024-03-01").count, 1);
  assert.deepEqual(
    pastPeriods(g, plays, games, "2024-05-01").map((h) => h.count),
    [2, 1],
  );
  assert.equal(run(g, plays, "2024-04-04").count, 0);
});
test("one-off pace distinguishes zero, future, ended and complete", () => {
  const g = {
    ...base,
    repeat: "Once",
    end: "2024-01-20",
    amount: 10,
    kind: "Plays",
  };
  const list = [play(), play()];
  assert.equal(run(g, [], "2024-01-05").forecast, undefined);
  assert.equal(run(g, list, "2023-12-31").status, "Upcoming");
  const r = run(g, list, "2024-01-04");
  assert.equal(r.expected, 2);
  assert.equal(r.forecast, g.end);
  assert.equal(r.weekly, 3.5);
  assert.equal(run(g, list, "2024-01-21").status, "Ended");
  assert.equal(run({ ...g, amount: 1 }, list).percent, 100);
  assert.equal(run({ ...g, amount: 1 }, list).count, 2);
});
test("filtered days, games and minutes expose only supporting plays", () => {
  const g = {
    ...base,
    filters: {
      ...emptyFilters(),
      players: [me.uuid, pal.uuid],
      match: "Exact",
      mode: "Cooperative",
    },
  };
  const rows = [
    play(),
    play(games[0], start, { coop: true, players: [me] }),
    play(games[1], start, { coop: true }),
    play(games[0], start, { coop: true, minutes: 0 }),
    play(games[1], start, { coop: true }),
  ];
  assert.equal(run({ ...g, kind: "Active days" }, rows).count, 1);
  assert.equal(run({ ...g, kind: "Distinct games" }, rows).count, 2);
  const minutes = run({ ...g, kind: "Minutes" }, rows);
  assert.equal(minutes.count, 120);
  assert.equal(minutes.evidence.length, 2);
});
test("challenge validation separates sample, stored definitions and progress", () => {
  assert.ok(storedGoals.safeParse([fixed]).success);
  assert.equal(storedGoals.safeParse([base, base]).success, false);
  assert.equal(
    storedGoals.safeParse([
      { ...base, filters: { ...emptyFilters(), games: ["local:0"] } },
    ]).success,
    false,
  );
  for (const change of [
    { amount: 0 },
    { perGame: 101 },
    { kind: "Fixed grid" },
    { end: "2024-02-01" },
    { repeat: "Once", end: "2023-12-31" },
    { name: " " },
    { count: 12 },
    { version: 2 },
  ]) {
    assert.equal(goalSchema.safeParse({ ...base, ...change }).success, false);
  }
});
test("unlock evidence stops at the qualifying play and disappears on replacement", () => {
  const rows = Array.from({ length: 10 }, (_, i) =>
    play(games[0], i === 9 ? "2024-03-15" : start),
  );
  const other = play(games[0], "2024-04-02");
  const find = (plays) =>
    achievements(orderedPlays(plays), me).find(
      (b) => b.name === "At the table",
    );
  const first = find([other, ...rows]).levels[0];
  assert.deepEqual(first.unlock, { date: "2024-03-15", size: 10 });
  assert.equal(find(rows.slice(1)).levels[0].unlock, undefined);
  assert.equal(
    find([other, ...rows.slice(1)]).levels[0].unlock.date,
    other.date,
  );
  assert.equal(find([...rows.slice(1), { ...other, ignored: true }]).total, 9);
});
test("personal, cooperative and duration awards respect eligibility and evidence", () => {
  const results = [
    { player: me, winner: true },
    { player: pal, winner: true },
  ];
  const rows = [
    play(games[0], start, { results, minutes: 3000 }),
    play(games[0], start, { results, coop: true }),
    play(games[1], start, { minutes: 0 }),
  ];
  const badges = achievements(rows, me);
  assert.equal(badges.find((b) => b.name === "Better together").total, 1);
  assert.equal(badges.find((b) => b.name === "Victory lap").total, 1);
  assert.equal(
    badges.find((b) => b.name === "Time well spent").levels[1].unlock.size,
    1,
  );
  assert.ok(!achievements(rows).some((b) => b.category === "Personal"));
});
test("Discover explains its unfinished grid bonus and still honors hard choices", () => {
  const list = games
    .slice(0, 2)
    .map((g) => ({ ...g, minPlayers: 2, maxPlayers: 4 }));
  const input = {
    games: list,
    choices: {},
    plays: [],
    all: [],
    stars: [],
    selectedGames: [],
    records: [],
    query: "",
    buy: false,
    challenges: new Map([[list[1].uuid, "Game night"]]),
  };
  const first = discover(input).matches[0];
  assert.equal(first.game.uuid, list[1].uuid);
  assert.match(first.reasons.join(" "), /Game night/);
  assert.equal(
    discover({ ...input, choices: { players: 5 } }).matches.length,
    0,
  );
});

test("same-day unlocks follow local time before UUID, including offset-bearing records", () => {
  const late = play(games[0], start, {
    originalDate: "2024-01-01 19:00",
    minutes: 600,
  });
  const early = play(games[0], start, {
    originalDate: "2024-01-01T10:00:00Z",
    minutes: 600,
  });
  const b = achievements([late, early], me, "Europe/Rome").find(
    (b) => b.name === "Time well spent",
  );
  assert.deepEqual(b.evidence.slice(0, b.levels[0].unlock.size), [early]);
});
