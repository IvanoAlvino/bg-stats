import test from "node:test";
import assert from "node:assert/strict";
import { gameProfile, gameResults } from "../src/domain/game.ts";

const people = ["Red", "Blue", "Green"].map((name, id) => ({ name, id }));
const [me, blue] = people;
const glass = { id: 1, name: "Glass", highestWins: true, copies: [] };
function play(uuid, date, scores, options = {}) {
  const top = Math.max(...scores);
  const results = scores.map((score, i) => ({
    rank: score === top ? 1 : 2,
    winner: score === top,
    score: String(score),
    player: people[i],
    position: i,
    npc: false,
  }));
  return {
    uuid,
    date: date + " 18:30:00",
    game: glass,
    players: results.map((r) => r.player),
    winners: results.filter((r) => r.winner).map((r) => r.player),
    results,
    minutes: 60,
    coop: false,
    ...options,
  };
}
const history = [
  play("c", "2025-03-01", [30, 50]),
  play("b", "2024-06-01", [80, 40, 20], { minutes: 0 }),
  play("a", "2023-01-10", [60, 10], { minutes: 30 }),
];
const profile = (game, all, filtered = all, owner = me) =>
  gameProfile(game, all, filtered, owner ?? undefined, "UTC");

test("header figures are lifetime and the period is a separate figure", () => {
  const p = profile(glass, history, [history[0]]);
  assert.equal(p.lifetime.length, 3);
  assert.equal(p.period.length, 1);
  assert.equal(p.narrowed, true);
  assert.equal(profile(glass, history).narrowed, false);
  assert.equal(p.first.uuid, "a");
  assert.equal(p.last.uuid, "c");
  assert.equal(p.minutes, 90);
  assert.deepEqual(p.years, [
    { year: "2023", plays: 1 },
    { year: "2024", plays: 1 },
    { year: "2025", plays: 1 },
  ]);
});
test("my record has win rate, scores, streak and average time", () => {
  const p = profile(glass, history);
  assert.equal(p.mine.wins, 2);
  assert.equal(p.mine.resolved, 3);
  assert.equal(p.streak.best, 2);
  assert.equal(p.streak.current, 0);
  assert.equal(p.lastWin.uuid, "b");
  assert.deepEqual(p.time, { timed: 2, mean: 45 });
  assert.equal(p.longest.uuid, "c");
  assert.equal(p.scores.top.value, 80);
  assert.deepEqual(p.counts, [
    { players: 2, plays: 2 },
    { players: 3, plays: 1 },
  ]);
});
test("my win rate counts solo plays, plays against an NPC and team plays", () => {
  const solo = (uuid, date, winner, npcWins) => {
    const p = play(uuid, date, [10]);
    p.results[0].winner = winner;
    if (npcWins !== undefined)
      p.results.push({
        player: { id: 9, name: "Bot" },
        position: 1,
        npc: true,
        winner: npcWins,
      });
    return p;
  };
  const team = play("t", "2024-01-01", [5, 5, 3], { teams: true });
  team.results.forEach((r, i) => (r.team = i < 2 ? "A" : "B"));
  const plays = [
    ...history,
    solo("s1", "2025-04-01", true),
    solo("s2", "2025-04-02", false, true),
    // No winner recorded: the result is unknown and does not count.
    solo("s3", "2025-04-03", false),
    team,
  ];
  const p = profile(glass, plays);
  // 2 of 3 competitive, 1 of 2 solo, and the team win.
  assert.equal(p.mine.wins, 4);
  assert.equal(p.mine.resolved, 6);
  assert.equal(p.lifetime.length, 7);
  assert.equal(p.streak.current, 0);
  assert.equal(p.lastWin.uuid, "s1");
});
test("results give wins, win rate, average and best score for each player", () => {
  const r = gameResults(history, glass);
  assert.deepEqual(
    r.players.map((p) => [
      p.player.name,
      p.plays.length,
      p.wins,
      p.resolved,
      p.average,
      p.best,
    ]),
    [
      ["Blue", 3, 1, 3, 100 / 3, 50],
      ["Red", 3, 2, 3, 170 / 3, 80],
      ["Green", 1, 0, 1, 20, 20],
    ],
  );
  assert.equal(r.players[1].rate, 2 / 3);
  // The wins know their plays, so the page can list them.
  assert.deepEqual(
    r.players[1].won.map((p) => p.uuid),
    ["b", "a"],
  );
  assert.deepEqual(r.players[2].won, []);
  // The best score knows its play, so the page can open it.
  assert.equal(r.players[1].bestPlay.uuid, "b");
  assert.equal(r.players[2].bestPlay.uuid, "b");
  assert.deepEqual(r.roles, []);
});
test("a cooperative game gives each player the result of the party", () => {
  const spirit = { id: 2, name: "Spirit", cooperative: true, copies: [] };
  const coop = (uuid, humans, npc) => ({
    uuid,
    date: "2025-01-0" + uuid + " 18:30:00",
    game: spirit,
    players: [me, blue],
    winners: humans ? [me, blue] : [],
    minutes: 60,
    coop: true,
    results: [
      { player: me, position: 0, npc: false, winner: humans, role: "River" },
      { player: blue, position: 1, npc: false, winner: humans },
      ...(npc === undefined
        ? []
        : [{ player: people[2], position: 2, npc: true, winner: npc }]),
    ],
  });
  // A win, a loss against the game, and a play without a known result.
  const plays = [coop("3", true), coop("2", false, true), coop("1", undefined)];
  const r = gameResults(plays, spirit);
  assert.deepEqual(
    r.players.map((p) => [
      p.player.name,
      p.plays.length,
      p.wins,
      p.losses,
      p.resolved,
      p.rate,
    ]),
    [
      ["Blue", 3, 1, 1, 2, 0.5],
      ["Red", 3, 1, 1, 2, 0.5],
    ],
  );
  assert.deepEqual(
    r.players[0].lost.map((p) => p.uuid),
    ["2"],
  );
  assert.deepEqual(
    r.roles.map((x) => [x.role, x.wins, x.losses]),
    [["River", 1, 1]],
  );
  // The game wins the play that the party loses.
  assert.deepEqual(
    [r.opponent.plays.length, r.opponent.wins, r.opponent.losses],
    [3, 1, 1],
  );
  assert.deepEqual(
    r.opponent.won.map((p) => p.uuid),
    ["2"],
  );
  assert.equal(r.opponent.rate, 0.5);
  assert.equal(gameResults(history, glass).opponent, undefined);
});
test("the lowest score is the best score when low scores win", () => {
  const low = { ...glass, highestWins: false };
  const plays = history.map((p) => ({ ...p, game: low }));
  const red = gameResults(plays, low).players.find(
    (p) => p.player.name === "Red",
  );
  assert.equal(red.best, 30);
  assert.equal(red.bestPlay.uuid, "c");
});
test("results group by role, and by role for each player", () => {
  const withRoles = (p, roles) => ({
    ...p,
    results: p.results.map((r, i) => ({ ...r, role: roles[i] })),
  });
  const plays = [
    withRoles(history[0], ["Fox", "Owl"]),
    withRoles(history[1], ["Owl", "Fox", undefined]),
    withRoles(history[2], ["Fox", "Owl"]),
  ];
  const r = gameResults(plays, glass);
  assert.deepEqual(
    r.roles.map((x) => [x.role, x.plays.length, x.wins, x.average, x.best]),
    [
      ["Fox", 3, 1, 130 / 3, 60],
      ["Owl", 3, 2, 140 / 3, 80],
    ],
  );
  const red = r.players.find((p) => p.player.name === "Red");
  assert.deepEqual(
    red.roles.map((x) => [x.role, x.plays.length, x.wins, x.resolved]),
    [
      ["Fox", 2, 1, 2],
      ["Owl", 1, 1, 1],
    ],
  );
  // A result without a role is in the player row only.
  const green = r.players.find((p) => p.player.name === "Green");
  assert.deepEqual(green.roles, []);
  assert.equal(green.plays.length, 1);
});
test("a team play counts for each teammate and a team role is a role", () => {
  const team = play("t", "2024-01-01", [5, 5, 3], { teams: true });
  team.results.forEach((r, i) => {
    r.team = i < 2 ? "A" : "B";
    r.teamRole = i < 2 ? "Hunters" : "Prey";
  });
  const r = gameResults([team], glass);
  assert.deepEqual(
    r.players.map((p) => [p.player.name, p.wins, p.resolved]),
    [
      ["Blue", 1, 1],
      ["Green", 0, 1],
      ["Red", 1, 1],
    ],
  );
  assert.deepEqual(
    r.roles.map((x) => [x.role, x.plays.length, x.wins, x.resolved]),
    [
      ["Hunters", 1, 2, 2],
      ["Prey", 1, 0, 1],
    ],
  );
});
test("a play without a known result counts as a play but not as a result", () => {
  const open = play("o", "2025-05-01", [10]);
  open.results[0].winner = false;
  const [red] = gameResults([open], glass).players;
  assert.equal(red.plays.length, 1);
  assert.equal(red.resolved, 0);
  assert.equal(red.rate, undefined);
  assert.equal(red.best, 10);
});
test("a library without an owner has no personal record", () => {
  const p = profile(glass, history, history, null);
  assert.equal(p.mine, undefined);
  assert.equal(p.streak, undefined);
});
test("a co-op game reports the success rate of the party", () => {
  const coop = { id: 2, name: "Tide", cooperative: true };
  const result = (uuid, date, winner) => {
    const p = play(uuid, date, [1, 1], { game: coop, coop: true });
    for (const r of p.results) r.winner = winner;
    return p;
  };
  const p = profile(coop, [
    result("z", "2025-01-03", true),
    result("y", "2025-01-02", false),
    result("x", "2025-01-01", true),
  ]);
  assert.equal(p.mine, undefined);
  assert.equal(p.mission.wins, 2);
  // Nobody won: a loss, also without an NPC opponent.
  assert.equal(p.mission.losses, 1);
  assert.equal(p.mission.unknown, 0);
  assert.equal(p.mission.decided, 3);
  assert.equal(p.mission.rate, 2 / 3);
  assert.equal(p.streak, undefined);
});
const h0 = (game) => ({ ...history[0], game });
test("a game without points has no score figures", () => {
  const plain = { ...glass, noPoints: true };
  const p = profile(
    plain,
    history.map((h) => ({ ...h, game: plain })),
  );
  assert.equal(p.scores.count, 0);
  assert.equal(gameResults([h0(plain)], plain).players[0].best, undefined);
  assert.equal(p.time.mean, 45);
});
test("a game with no plays has empty figures", () => {
  const p = profile({ id: 9, name: "Shelf" }, history);
  assert.equal(p.lifetime.length, 0);
  assert.equal(p.first, undefined);
  assert.deepEqual(p.years, []);
  assert.equal(p.time.mean, undefined);
  assert.deepEqual(p.copies, []);
});
test("plays as an expansion count as uses but not as results", () => {
  const autumn = { id: 5, name: "Autumn", expansion: true };
  const plays = [
    { ...history[0], expansions: [autumn] },
    history[1],
    { ...history[2], ignored: true, expansions: [autumn] },
  ];
  const p = profile(autumn, plays);
  assert.equal(p.lifetime.length, 1);
  assert.equal(p.asExpansion.length, 1);
  assert.equal(p.own.length, 0);
  assert.equal(p.mine, undefined);
  assert.equal(p.scores.count, 0);
});
test("a pure expansion counts the players of the plays of its base game", () => {
  const autumn = { id: 5, name: "Autumn", expansion: true };
  const other = { id: 6, name: "Brass" };
  const plays = [
    { ...history[0], expansions: [autumn] },
    { ...history[1], expansions: [autumn] },
    history[2],
    // One play with another base game: the game most used counts.
    { ...history[2], uuid: "x", game: other, expansions: [autumn] },
  ];
  const p = profile(autumn, plays);
  assert.equal(p.host.name, "Glass");
  assert.deepEqual(p.counts, [
    { players: 2, plays: 1 },
    { players: 3, plays: 1 },
  ]);
  // A game with plays of its own has no base game here.
  assert.equal(profile(glass, plays).host, undefined);
  assert.equal(profile(glass, plays).counts[0].plays, 2);
});
test("each copy has its own cost from its linked plays", () => {
  const owned = {
    ...glass,
    copies: [
      { uuid: "k1", status: ["Owned"], price: "30", currency: "eur" },
      { uuid: "k2", status: ["Wishlist"] },
    ],
  };
  const plays = history.map((h, i) => ({
    ...h,
    game: owned,
    copyUuid: i < 2 ? "k1" : undefined,
  }));
  const [first, second] = profile(owned, plays).copies;
  assert.equal(first.linked.length, 2);
  assert.equal(first.perPlay, 15_000_000n);
  assert.equal(first.perHour, 30_000_000n);
  assert.equal(first.currency, "EUR");
  assert.equal(second.price, undefined);
  assert.equal(second.perPlay, undefined);
  assert.equal(second.index, 2);
});
