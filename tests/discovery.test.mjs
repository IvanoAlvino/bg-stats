import test from "node:test";
import assert from "node:assert/strict";
import { discover, draw, describe } from "../src/domain/discovery.ts";
import { normalize } from "../src/domain/import.ts";
import { localExplorer } from "../src/domain/explorer.ts";
import { fixture } from "./backup.mjs";

const game = (id, change = {}) => ({
  id,
  uuid: "game-" + id,
  name: "Moon " + id,
  copies: [{ status: ["Owned"] }],
  minPlayers: 2,
  maxPlayers: 5,
  minMinutes: 30,
  maxMinutes: 60,
  cooperative: false,
  ...change,
});
const play = (game, minutes) => ({ game, minutes, players: [{}, {}] });
const find = (games, choices = {}, patch = {}) =>
  discover({
    games,
    choices,
    plays: [],
    all: [],
    selectedGames: [],
    records: [],
    query: "",
    buy: false,
    ...patch,
  });
const ids = (result) => result.matches.map((r) => r.game.id);

test("Android metadata supplies numeric bounds and credited designers", () => {
  const raw = fixture();
  Object.assign(raw.games[0], {
    minPlayerCount: "2",
    maxPlayerCount: 5,
    minPlayTime: 20,
    maxPlayTime: "40",
    designers: [{ name: "A" }, "B"],
  });
  const data = localExplorer(normalize(JSON.stringify(raw)));
  const d = describe(data.games.find((g) => g.id === 1));
  assert.equal(d.players, "2–5");
  assert.equal(d.time, "20–40");
  assert.deepEqual(d.designers, ["A", "B"]);
});
test("player, time and style limits reject mismatches even with unknown details allowed", () => {
  const games = [
    game(1),
    game(2, { maxPlayers: undefined }),
    game(3, { minPlayers: 5 }),
    game(4, { maxMinutes: 75 }),
    game(5, { cooperative: true }),
    game(6, { maxMinutes: undefined }),
  ];
  const filters = { minutes: 60, players: 4, style: "Competitive" };
  const result = find(games, filters);
  assert.deepEqual(ids(result), [1]);
  assert.equal(result.uncertain, 2);
  assert.deepEqual(ids(find(games, { ...filters, unknown: true })), [1, 2, 6]);
  assert.deepEqual(ids(find(games, { ...filters, style: "Cooperative" })), [5]);
});
test("group history and actual duration are based on filtered matches and known times only", () => {
  const g = game(1),
    p = play(g, 40),
    untimed = play(g, 0),
    other = { ...play(g, 200), players: [{}] };
  const plays = [p, untimed, other, { ...p, ignored: true }];
  const result = find(
    [g],
    { players: 2 },
    { plays, all: [...plays, play(g, 100)] },
  ).matches[0];
  assert.equal(result.actual, 40);
  assert.equal(result.timed, 1);
  assert.deepEqual(result.evidence, [p, untimed]);
  assert.equal(result.lifetime, 4);
});
test("expansion-only candidates need an owned recorded pairing or explicit unknown inclusion", () => {
  const base = game(1),
    exp = game(2, { expansion: true }),
    dual = game(3, { expansion: true, base: true });
  const all = [{ ...play(base, 50), expansions: [exp] }];
  assert.deepEqual(ids(find([base, exp, dual])), [1, 3]);
  assert.deepEqual(ids(find([exp], { expansions: true })), []);
  assert.deepEqual(ids(find([exp], { expansions: true, unknown: true })), [2]);
  assert.match(
    find(
      [base, exp],
      { expansions: true },
      { all, selectedGames: [exp.uuid] },
    ).matches[0].reasons.join(" "),
    /Moon 1/,
  );
  assert.deepEqual(
    ids(
      find(
        [exp],
        { expansions: true, unknown: true },
        { all: [{ ...all[0], game: { ...base, copies: [] } }] },
      ),
    ),
    [],
  );
});
test("buy excludes owned titles and duplicate catalog matches, and earn wishlist weight", () => {
  const a = game(1, { bggId: 25, designerNames: ["Renée"] }),
    b = game(2, {
      copies: [{ status: ["Wishlist"] }],
      designerNames: ["Renée"],
    }),
    c = game(3, { bggId: 25, copies: [] });
  const result = find(
    [a, b, c],
    { scope: "Wishlist" },
    { buy: true, query: "renee" },
  );
  assert.deepEqual(ids(result), [2]);
  assert.match(result.matches[0].reasons.join(" "), /On your wishlist/);
  assert.equal(find([a, c], {}, { buy: true }).pool, 0);
  const records = [{ uuid: c.uuid, id: 26, manual: true }];
  assert.deepEqual(ids(find([a, c], {}, { buy: true, records })), [3]);
});
test("community fields only fill missing values and do not replace personal ratings", () => {
  const g = game(1, { maxMinutes: undefined, rating: "8" });
  const records = [
    {
      uuid: g.uuid,
      id: 45,
      facts: {
        name: "Other",
        minPlayers: 9,
        maxMinutes: 50,
        weight: 3.7,
        rating: 4,
      },
    },
  ];
  const item = find([g], { players: 3, complexity: "Heavy" }, { records })
    .matches[0];
  assert.equal(item.min, 2);
  assert.equal(item.long, 50);
  assert.equal(item.game.rating, "8");
  assert.equal(item.game.name, g.name);
  assert.equal(
    find([g], { complexity: "Light" }, { records }).matches.length,
    0,
  );
});
test("uniform and weighted draws use all matches, handle empty pools and respect boundaries", () => {
  const matches = [
    { score: 3, unknown: [] },
    { score: 1, unknown: [] },
  ];
  assert.equal(draw([], true), undefined);
  assert.equal(
    draw(matches, false, () => 0.5),
    matches[1],
  );
  assert.equal(
    draw(matches, true, () => 0.5),
    matches[0],
  );
  assert.equal(
    draw(matches, true, () => 0.75),
    matches[1],
  );
  assert.equal(
    draw(matches, true, () => 0),
    matches[0],
  );
});

test("BGG candidates form a separate Buy pool and score on taste, fit and rank", () => {
  const facts = (change = {}) => ({
    name: "x",
    designers: [],
    mechanics: [],
    categories: [],
    ...change,
  });
  const games = [game(1, { designers: "Rae" }), game(2)];
  const records = [
    {
      uuid: "game-1",
      id: 11,
      manual: false,
      state: "ready",
      facts: facts({ mechanics: ["Drafting"] }),
    },
  ];
  const candidates = [
    { id: 500, name: "Top", rank: 1, top: true },
    { id: 502, name: "Trend", rank: 4000, hot: 2 },
    {
      id: 501,
      name: "Fit",
      rank: 150,
      top: true,
      hot: 40,
      facts: facts({
        designers: ["Rae"],
        mechanics: ["Drafting", "Cooperative Game"],
        minPlayers: 1,
        maxPlayers: 4,
        maxMinutes: 45,
        weight: 2.4,
        bestPlayers: [3],
      }),
    },
  ];
  const all = [{ ...play(games[0], 30), players: [{}, {}, {}] }];
  const buy = (choices) =>
    find(games, choices, { buy: true, all, records, candidates });
  // The default Buy pool stays local.
  assert.equal(buy({ unknown: true }).pool, 0);
  const known = buy({ scope: "BGG top ranked", players: 3 });
  assert.equal(known.pool, 2);
  assert.equal(known.uncertain, 1);
  assert.deepEqual(ids(known), [-501]);
  const [fit] = known.matches;
  assert.equal(fit.game.cooperative, true);
  assert.deepEqual(fit.reasons, [
    "Fits your table",
    "Best with 3 players",
    "By Rae, a designer you play",
    "Mechanics you play: Drafting",
    "Not in your library · BGG rank #150",
    "On the BGG hot list",
  ]);
  assert.equal(fit.score, 1 + 3 + 2 + 3 + 1 + 2 + 1);
  // The hot list is a different pool with its own reason.
  const trend = buy({ scope: "BGG hot games", unknown: true });
  assert.deepEqual(ids(trend), [-501, -502]);
  assert.deepEqual(trend.matches[1].reasons, [
    "Not in your library · #2 on the BGG hot list",
    "BGG rank #4000",
  ]);
  assert.equal(
    trend.matches[0].reasons.at(-2),
    "Not in your library · #40 on the BGG hot list",
  );
  assert.deepEqual(
    ids(buy({ scope: "BGG top ranked", players: 3, unknown: true })),
    [-501, -500],
  );
  assert.deepEqual(
    ids(buy({ scope: "BGG top ranked", complexity: "Heavy", unknown: true })),
    [-500],
  );
  // Without candidates the pool is empty, not an error.
  assert.equal(find(games, { scope: "BGG top ranked" }, { buy: true }).pool, 0);
});
