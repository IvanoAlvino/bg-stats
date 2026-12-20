import test from "node:test";
import assert from "node:assert/strict";
import {
  anchorLabel,
  bucketUnit,
  buckets,
  gameRows,
  locationShares,
  overviewBounds,
  overviewStats,
  playerRows,
  stepAnchor,
  weekdayShares,
} from "../src/domain/overview.ts";

const me = { id: 1, name: "Sky" },
  friend = { id: 2, name: "Leaf" },
  anon = { id: 3, name: "Unknown", anonymous: true },
  home = { id: 1, name: "Home" },
  club = { id: 2, name: "Club" };
function play(id, patch = {}) {
  return {
    uuid: "p" + id,
    game: { id, name: "Game " + id },
    players: [me, friend],
    winners: [me],
    minutes: 30,
    coop: false,
    date: "2025-01-03",
    ...patch,
  };
}
const select = (patch) => ({ span: "Month", games: [], ...patch });

test("bounds follow the span and the anchor", () => {
  assert.deepEqual(
    overviewBounds(select({ anchor: "2024-02-10" }), "2026-12-20"),
    { start: "2024-02-01", end: "2024-02-29" },
  );
  assert.deepEqual(overviewBounds(select({}), "2026-12-20"), {
    start: "2026-12-01",
    end: "2026-12-31",
  });
  assert.deepEqual(
    overviewBounds(
      select({ span: "Year", anchor: "2025-06-10" }),
      "2026-12-20",
    ),
    { start: "2025-01-01", end: "2025-12-31" },
  );
  assert.deepEqual(overviewBounds(select({ span: "All" }), "2026-12-20"), {
    start: "",
    end: "",
  });
  assert.deepEqual(
    overviewBounds(
      select({ span: "Custom", start: "2025-01-05", end: "2025-02-01" }),
      "2026-12-20",
    ),
    { start: "2025-01-05", end: "2025-02-01" },
  );
});

test("steps cross the end of a year", () => {
  assert.equal(stepAnchor("2026-12-20", "Month", 1), "2027-01-01");
  assert.equal(stepAnchor("2026-01-31", "Month", -1), "2025-12-01");
  assert.equal(stepAnchor("2026-06-15", "Year", -1), "2025-01-01");
  assert.equal(anchorLabel("2026-12-20", "Month"), "Dec 2026");
  assert.equal(anchorLabel("2026-12-20", "Year"), "2026");
});

test("a custom period selects its unit by its length", () => {
  const unit = (start, end) => bucketUnit("Custom", { start, end });
  assert.equal(unit("2025-01-01", "2025-01-31"), "Day");
  assert.equal(unit("2025-01-01", "2025-02-01"), "Month");
  assert.equal(unit("2024-01-01", "2024-12-31"), "Month");
  assert.equal(unit("2024-01-01", "2025-01-01"), "Year");
  assert.equal(bucketUnit("Month", { start: "", end: "" }), "Day");
  assert.equal(bucketUnit("Year", { start: "", end: "" }), "Month");
  assert.equal(bucketUnit("All", { start: "", end: "" }), "Year");
});

test("buckets include the periods without plays", () => {
  const a = play(1, { date: "2025-01-03" }),
    b = play(2, { date: "2025-01-03", minutes: 60 }),
    c = play(3, { date: "2025-03-09" });
  const daily = buckets(
    [a, b],
    { start: "2025-01-01", end: "2025-01-31" },
    "Day",
  );
  assert.equal(daily.length, 31);
  assert.deepEqual(daily[2].plays, [a, b]);
  assert.equal(daily[2].minutes, 90);
  assert.equal(daily[2].label, "3");
  assert.equal(daily[2].title, "3 Jan 2025");
  assert.equal(daily[3].plays.length, 0);
  const monthly = buckets(
    [a, b, c],
    { start: "2025-01-01", end: "2025-12-31" },
    "Month",
  );
  assert.deepEqual(
    monthly.map((m) => m.plays.length),
    [2, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  );
  assert.equal(monthly[2].label, "Mar");
  // All time: from the year of the first play to the year of the last play.
  const yearly = buckets(
    [a, play(4, { date: "2027-05-01" })],
    { start: "", end: "" },
    "Year",
  );
  assert.deepEqual(
    yearly.map((y) => [y.label, y.plays.length]),
    [
      ["2025", 1],
      ["2026", 0],
      ["2027", 1],
    ],
  );
  assert.deepEqual(buckets([], { start: "", end: "" }, "Year"), []);
});

test("weekdays start on the first day of the week", () => {
  // 2025-01-03 is a Friday, 2025-01-05 is a Sunday.
  const rows = [play(1), play(2), play(3, { date: "2025-01-05" })];
  const monday = weekdayShares(rows, "Monday");
  assert.deepEqual(
    monday.map((d) => d.label),
    [
      "Monday",
      "Tuesday",
      "Wednesday",
      "Thursday",
      "Friday",
      "Saturday",
      "Sunday",
    ],
  );
  assert.deepEqual(
    monday.map((d) => d.plays.length),
    [0, 0, 0, 0, 2, 0, 1],
  );
  const sunday = weekdayShares(rows, "Sunday");
  assert.equal(sunday[0].label, "Sunday");
  assert.equal(sunday[0].plays.length, 1);
});

test("locations keep the top groups, then Other and No location", () => {
  const rows = [
    play(1, { place: home }),
    play(2, { place: home }),
    play(3, { place: club }),
    play(4, { place: { id: 3, name: "Cafe" } }),
    play(5),
  ];
  assert.deepEqual(
    locationShares(rows, 2).map((s) => [s.label, s.plays.length, s.kind]),
    [
      ["Home", 2, undefined],
      ["Cafe", 1, undefined],
      ["Other", 1, "other"],
      ["No location", 1, "none"],
    ],
  );
  assert.deepEqual(
    locationShares(rows.slice(0, 3)).map((s) => s.label),
    ["Home", "Club"],
  );
});

test("figures count different locations, named players and days", () => {
  const rows = [
    play(1, { place: home }),
    play(1, { place: club, date: "2025-01-04", players: [me, anon] }),
    play(2, { minutes: 0 }),
  ];
  const stats = overviewStats(rows, me);
  assert.deepEqual(
    [
      stats.plays,
      stats.locations,
      stats.players,
      stats.hIndex,
      stats.minutes,
      stats.days,
    ],
    [3, 2, 2, 1, 60, 2],
  );
  assert.deepEqual(stats.timed, rows.slice(0, 2));
  // One game with one or more plays: the game with the most plays.
  assert.deepEqual(stats.core, rows.slice(0, 2));
  // Equal counts: the first name. The owner is not the top player.
  assert.deepEqual(stats.topLocation, { name: "Club", count: 1 });
  assert.deepEqual(stats.topPlayer, { name: "Leaf", count: 2 });
  assert.deepEqual(overviewStats(rows).topPlayer, { name: "Sky", count: 3 });
  assert.equal(overviewStats([]).topLocation, undefined);
});

test("game rows and player rows", () => {
  const result = (first, second) => [
    { player: me, position: 0, npc: false, winner: first },
    { player: friend, position: 1, npc: false, winner: second },
  ];
  const rows = [
    play(1, { place: home, results: result(true, false) }),
    play(1, { place: club, results: result(false, true), minutes: 45 }),
    // No result: the play counts, but not for the win rate.
    play(2, { players: [me, anon] }),
  ];
  const games = gameRows(rows);
  assert.deepEqual(
    games.map((g) => [
      g.game.name,
      g.plays.length,
      g.minutes,
      g.locations,
      g.players,
    ]),
    [
      ["Game 1", 2, 75, 2, 2],
      ["Game 2", 1, 30, 0, 1],
    ],
  );
  const players = playerRows(rows);
  assert.deepEqual(
    players.map((p) => [
      p.player.name,
      p.plays.length,
      p.games,
      p.wins,
      p.rate,
      p.minutes,
    ]),
    [
      ["Sky", 3, 2, 1, 0.5, 105],
      ["Leaf", 2, 1, 1, 0.5, 75],
    ],
  );
  const unresolved = playerRows([play(2)]);
  assert.equal(unresolved[0].wins, undefined);
  assert.equal(unresolved[0].rate, undefined);
});
