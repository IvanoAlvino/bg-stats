import { normalize } from "../src/domain/import.ts";
import test from "node:test";
import assert from "node:assert/strict";
import {
  appearances,
  chronological,
  comparison,
  contest,
  cooperative,
  mission,
  individual,
  summary,
  tally,
  winRates,
} from "../src/domain/contests.ts";
import { replay } from "../src/domain/ratings.ts";
import {
  averageMinutes,
  byPlayerCount,
  distribution,
  scoring,
  scoreSummary,
} from "../src/domain/scores.ts";
import { measures } from "../src/domain/analytics.ts";
import { localExplorer } from "../src/domain/explorer.ts";
import { fixture } from "./backup.mjs";

const people = ["Red", "Blue", "Green", "Yellow"].map((name, id) => ({
  name,
  id,
}));
const [a, b, c] = people;
function play(uuid, ranks, options = {}) {
  const results = ranks.map((rank, i) => ({
    rank,
    winner: rank === undefined ? undefined : rank === 1,
    player: people[i],
    position: i,
    npc: false,
  }));
  return {
    uuid,
    date: "2025-01-15 18:30:00",
    game: { id: 1, name: "Glass" },
    players: results.map((r) => r.player),
    winners: results.filter((r) => r.winner).map((r) => r.player),
    results,
    minutes: 20,
    ...options,
  };
}
const run = (plays, id = 1) => replay(plays, id, "UTC");
const near = (x, y) => assert.ok(Math.abs(x - y) < 0.00001, x + " vs " + y);
test("TrueSkill v1 agrees with a standard two-player update and a draw tightens both priors", () => {
  const win = run([play("a", [1, 2])]);
  const [first, second] = win.board;
  near(first.after.mu, 29.395832);
  near(first.after.sigma, 7.171476);
  near(second.after.mu, 20.604168);
  near(first.score, first.after.mu - 3 * first.after.sigma);
  const draw = run([play("a", [1, 1])]);
  for (const row of draw.board) {
    near(row.after.mu, 25);
    assert.ok(row.after.sigma < row.before.sigma);
  }
});
test("replay uses stable time and UUID order, records an upset and keeps overall history separate", () => {
  const games = [
    play("b", [1, 2]),
    play("a", [1, 2]),
    play("c", [2, 1]),
    play("d", [2, 1], { game: { id: 2 } }),
  ];
  const result = run(games);
  assert.deepEqual(result, run([...games].reverse()));
  assert.deepEqual(
    result.rated.map((r) => r.uuid),
    ["a", "b", "c"],
  );
  assert.equal(result.uncertain, true);
  const blue = result.board.find((r) => r.player.id === b.id);
  assert.deepEqual(blue.before, blue.changes[1].after);
  assert.ok(blue.after.mu - blue.before.mu > 4.4);
  assert.equal(replay(games, undefined, "UTC").rated.length, 4);
  assert.equal(run(games, 2).rated.length, 1);
  assert.equal(
    run([play("e", [1, 2], { date: "2025-01-02" })]).uncertain,
    true,
  );
});
test("offset-bearing timestamps interleave with local times in the selected zone", () => {
  const games = [
    play("a", [1, 2], { date: "2025-01-15T18:00:00Z" }),
    play("b", [2, 1]),
  ];
  assert.equal(chronological(games, "Europe/Rome")[0].play.uuid, "b");
  assert.equal(chronological(games, "UTC")[0].play.uuid, "a");
});
test("a team is one competing side and teammates are never opponents", () => {
  const p = play("a", [1, 1, 2, 2], { teams: true });
  p.results.forEach((r, i) => (r.team = i < 2 ? "X" : "Y"));
  const result = run([p]);
  assert.equal(result.board.length, 4);
  near(result.board[0].after.mu, result.board[1].after.mu);
  assert.ok(result.board[0].after.mu > 25);
  const match = contest(p);
  assert.equal(match.sides.length, 2);
  assert.equal(appearances([match])[0].adjusted, 0.5);
  assert.equal(comparison([match], a, b).rate, undefined);
  assert.equal(comparison([match], a, c).rate, 1);
  p.results[0].winner = false;
  assert.equal(contest(p).reason, "Conflicting team results");
  p.results[0].team = undefined;
  assert.equal(contest(p).reason, "Unverified teams");
});
test("opponents are compared by place even when neither won, with reciprocal denominators", () => {
  const contests = [
    play("a", [2, 3, 1]),
    play("b", [1, 1]),
    play("c", [1, 2]),
    play("d", [1, 2], { coop: true }),
    play("e", [1, 2], { ignored: true }),
  ].map(contest);
  const forward = comparison(contests, a, b);
  assert.equal(forward.meetings.length, 3);
  assert.equal(forward.ahead, 2);
  assert.equal(forward.ties, 1);
  near(forward.rate, 2.5 / 3);
  near(forward.rate + comparison(contests, b, a).rate, 1);
  assert.equal(comparison(contests, a, a).rate, undefined);
});
test("exclusions never change rating parameters or comparison counts", () => {
  const npc = play("n", [1, 2]),
    anonymous = play("a", [1, 2]),
    conflict = play("c", [1, 2]),
    duplicate = play("d", [1, 2]);
  npc.results[1].npc = true;
  anonymous.results[1].player = { ...b, anonymous: true };
  conflict.results[0].winner = false;
  duplicate.results[1].player = a;
  const games = [
    npc,
    anonymous,
    conflict,
    duplicate,
    play("s", [1]),
    play("i", [1, 2], { ignored: true }),
    play("x", [2, 3]),
  ];
  const r = run(games);
  assert.deepEqual(r.board, []);
  assert.equal(r.excluded.get("NPC or anonymous player").length, 2);
  assert.equal(r.excluded.get("Conflicting ranks and winners").length, 1);
  assert.equal(r.excluded.get("Invalid rank").length, 1);
  assert.deepEqual(r, run(games));
  assert.equal(comparison(games.map(contest), a, b).meetings.length, 0);
});
test("shared wins split credit, unresolved losers receive no invented order", () => {
  const rows = appearances([contest(play("a", [1, 1, 3, 4]))]);
  assert.deepEqual(summary([rows[0]]), {
    wins: 1,
    shared: 1,
    rate: 1,
    adjusted: 0.25,
  });
  near(summary(rows).adjusted, 0);
  const manual = play("m", [1, 2, 3], {
    manualWinner: true,
    game: { id: 1, highestWins: true },
  });
  for (const r of manual.results) {
    delete r.rank;
    r.score = String(r.position);
  }
  const result = contest(manual);
  assert.equal(result.reason, "Winners only");
  assert.equal(appearances([result])[0].won, true);
  assert.equal(run([manual]).rated.length, 0);
});
test("numeric inference requires a verified direction and consistent outcomes", () => {
  const p = play("p", [undefined, undefined]);
  p.results[0].score = "0";
  p.results[1].score = "3.5";
  assert.equal(contest(p).reason, "Incomplete outcome");
  p.game.highestWins = false;
  assert.equal(contest(p).margin, 3.5);
  assert.equal(contest(p).sides[0].rank, 1);
  assert.equal(measures([p], a, new Set()).winRate.value, 100);
  p.results[1].score = "0";
  assert.equal(contest(p).margin, 0);
  p.game.noPoints = true;
  assert.equal(contest(p).sides.length, 0);
  const manual = play("m", [2, 1], {
    game: { id: 1, highestWins: false },
    manualWinner: true,
  });
  manual.results[0].score = "1";
  manual.results[1].score = "20";
  assert.equal(contest(manual).margin, undefined);
});
test("mission totals count the party once and unknown results reset streaks", () => {
  const win = play("w", [1, 1], { coop: true });
  // No winner flags: unknown. Nobody won, with or without an NPC: a loss.
  const unknown = play("u", [undefined, undefined], { coop: true });
  assert.equal(mission(play("n", [2, 2], { coop: true })), false);
  const loss = play("l", [2, 2, 1], { coop: true });
  loss.results[2].npc = true;
  assert.deepEqual(cooperative([loss, win, win, unknown, win]), {
    wins: 3,
    losses: 1,
    unknown: 1,
    best: 2,
    streak: 1,
  });
});
test("distribution and compatible categories retain zero, separate rounds and skip unmatched cells", () => {
  assert.deepEqual(distribution([4, 0, 2]), {
    min: 0,
    max: 4,
    q1: 1,
    median: 2,
    q3: 3,
    n: 3,
    sd: 2,
    mean: 2,
  });
  assert.equal(distribution([1]).sd, undefined);
  const p = play("p", [1, 2]);
  const row = {
    label: "Gems",
    section: "Points",
    cells: [
      { position: 0, value: "0" },
      { position: null, value: "4" },
      { position: 1, value: " " },
    ],
  };
  p.results[0].score = "0";
  p.results[1].score = "1e3";
  const result = scoring(
    [p],
    new Map([
      ["p", [row, { ...row, round: true }, { ...row, label: "Subtotal" }]],
    ]),
  );
  assert.equal(result.categories.size, 2);
  assert.equal(result.scores.length, 1);
  for (const cells of result.categories.values()) {
    assert.equal(cells.length, 1);
    assert.equal(cells[0].value, 0);
    assert.equal(cells[0].won, true);
  }
  assert.deepEqual(
    [...result.categories.values()].map((cells) => cells[0].label),
    ["Points / Gems", "Rounds · Points / Gems"],
  );
  const unnamed = scoring(
    [p],
    new Map([["p", [{ ...row, section: "Group 1", label: "Scoring track" }]]]),
  );
  assert.equal([...unnamed.categories.values()][0][0].label, "Scoring track");
});

test("projection preserves scoring direction, game team defaults, manual overrides and sheet versions", () => {
  const data = fixture();
  Object.assign(data.games[0], { highestWins: 0, noPoints: 0, usesTeams: 1 });
  data.plays[0].manualWinner = true;
  data.plays.push({
    ...data.plays[0],
    usesTeams: 0,
    uuid: "00000000-0000-4000-8000-000000000033",
    scoresheet: JSON.stringify({ version: 2, rounds: [] }),
  });
  const { plays } = localExplorer(normalize(JSON.stringify(data)));
  assert.equal(plays[0].game.highestWins, false);
  assert.equal(plays[0].teams, true);
  assert.equal(plays[1].teams, false);
  assert.equal(plays[0].manualWinner, true);
  assert.notEqual(plays[0].template, plays[1].template);
});
test("win rates count a shared win once, exclude team, co-op and solo plays and total each row", () => {
  const glass = { id: 1, name: "Glass" },
    stone = { id: 2, name: "Stone" };
  const team = play("t", [1, 1, 2, 2], { teams: true });
  team.results.forEach((r, i) => (r.team = i < 2 ? "X" : "Y"));
  const solo = play("s", [1]);
  const rows = individual(
    [
      play("a", [1, 2]),
      play("b", [1, 1]),
      play("c", [2, 1], { game: stone }),
      play("d", [1, 2], { coop: true }),
      team,
      solo,
    ].map(contest),
  );
  const table = winRates(
    rows,
    (r) => r.member.player.id,
    (r) => r.play.game.id,
  );
  const red = table.get(a.id);
  assert.equal(red.total.resolved, 3);
  assert.equal(red.total.wins, 2);
  assert.equal(red.total.shared, 1);
  near(red.total.rate, 2 / 3);
  assert.equal(red.cells.get(glass.id).resolved, 2);
  assert.equal(red.cells.get(stone.id).wins, 0);
  assert.equal(red.cells.get(stone.id).rate, 0);
  assert.equal(table.get(b.id).total.wins, 2);
  assert.equal(table.has(c.id), false);
  assert.equal(tally([]).rate, undefined);
  assert.deepEqual(
    red.total.plays.map((p) => p.uuid),
    ["a", "b", "c"],
  );
});

function scored(uuid, values, options = {}) {
  const top = Math.max(...values);
  const p = play(
    uuid,
    values.map((v) => (v === top ? 1 : 2)),
    { game: { id: 1, name: "Glass", highestWins: true }, ...options },
  );
  p.results.forEach((r, i) => (r.score = String(values[i])));
  return p;
}
test("score summary separates winning and losing scores and counts a shared win as a win", () => {
  const plays = [
    scored("a", [50, 40, 30]),
    scored("b", [70, 70, 10]),
    scored("c", [20, 60]),
  ];
  const s = scoreSummary(scoring(plays, new Map()).scores);
  assert.equal(s.count, 8);
  assert.equal(s.top.value, 70);
  assert.equal(s.top.play.uuid, "b");
  assert.equal(s.highestLosing.value, 40);
  assert.equal(s.lowestWinning.value, 50);
  assert.equal(s.lowest.value, 10);
  assert.equal(s.averageWinning, (50 + 70 + 70 + 60) / 4);
  assert.equal(s.average, 350 / 8);
});
test("score summary of a game where the lowest score wins keeps literal labels", () => {
  const p = play("low", [1, 2], { game: { id: 1, highestWins: false } });
  p.results[0].score = "3";
  p.results[1].score = "9";
  const s = scoreSummary(scoring([p], new Map()).scores);
  assert.equal(s.top.value, 9);
  assert.equal(s.highestLosing.value, 9);
  assert.equal(s.lowestWinning.value, 3);
});
test("a co-op play uses the winner flags and a play without a result has no winning figures", () => {
  const coop = play("c", [1, 1], { coop: true });
  coop.results[0].score = "12";
  coop.results[1].score = "8";
  const won = scoreSummary(scoring([coop], new Map()).scores);
  assert.equal(won.averageWinning, 10);
  assert.equal(won.highestLosing, undefined);
  const open = play("o", [undefined, undefined]);
  open.results[0].score = "5";
  open.results[1].score = "6";
  const unknown = scoreSummary(scoring([open], new Map()).scores);
  assert.equal(unknown.top.value, 6);
  assert.equal(unknown.averageWinning, undefined);
  assert.equal(unknown.lowestWinning, undefined);
  assert.equal(scoreSummary([]).top, undefined);
});
test("average time ignores plays without a duration and groups by player count", () => {
  const plays = [
    scored("a", [50, 40], { minutes: 30 }),
    scored("b", [60, 20], { minutes: 0 }),
    scored("c", [90, 80, 70], { minutes: 90 }),
  ];
  assert.deepEqual(averageMinutes(plays), { timed: 2, mean: 60 });
  assert.deepEqual(averageMinutes([]), { timed: 0, mean: undefined });
  const rows = byPlayerCount(plays, scoring(plays, new Map()).scores);
  assert.deepEqual(
    rows.map((r) => [r.players, r.plays.length, r.time.mean, r.time.timed]),
    [
      [2, 2, 30, 1],
      [3, 1, 90, 1],
    ],
  );
  assert.equal(rows[0].average, 170 / 4);
  assert.equal(rows[0].averageWinning, 55);
  assert.equal(rows[1].averageWinning, 90);
});
test("the Insights player table counts individual plays only, as the player page does", async () => {
  const { playerRows } = await import("../src/domain/overview.ts");
  const team = play("t", [1, 1, 2, 2], { teams: true });
  team.results.forEach((r, i) => (r.team = i < 2 ? "X" : "Y"));
  const rows = playerRows([team, play("a", [2, 1])]);
  const red = rows.find((r) => r.player.name === "Red");
  assert.equal(red.plays.length, 2);
  assert.equal(red.wins, 0);
  assert.equal(red.rate, 0);
  const yellow = rows.find((r) => r.player.name === "Yellow");
  assert.equal(yellow.wins, undefined);
  assert.equal(yellow.rate, undefined);
});
test("a malformed time falls back to the day and does not throw", () => {
  const bad = play("x", [1, 2], { date: "2026-01-01 xx" });
  const rows = chronological([play("a", [1, 2]), bad], "UTC");
  assert.deepEqual(
    rows.map((r) => r.play.uuid),
    ["a", "x"],
  );
  assert.equal(rows[1].imprecise, true);
});
