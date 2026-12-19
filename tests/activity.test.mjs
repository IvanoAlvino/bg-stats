import test from "node:test";
import assert from "node:assert/strict";
import { sessions, timeline } from "../src/domain/sessions.ts";
import {
  activityStreak,
  calendarDays,
  calendarMode,
  playResult,
  gamingGroups,
  measure,
  memories,
  winStreak,
} from "../src/domain/activity.ts";
import { defaults, playDay } from "../src/domain/workspace.ts";

const a = { id: 1, uuid: "a" },
  b = { id: 2, uuid: "b" },
  c = { id: 3, uuid: "c" };
const play = (uuid, originalDate, patch = {}) => ({
  uuid,
  originalDate,
  date: playDay(originalDate, defaults),
  minutes: 30,
  place: { id: 5 },
  players: [a, b],
  game: { id: 1 },
  ...patch,
});
const run = (plays, edits = []) =>
  sessions(timeline(plays, defaults.timeZone), edits);
test("overnight sessions use the previous end and include a 90 minute gap", () => {
  const p = play("a", "2025-01-01 23:00"),
    q = play("b", "2025-01-02T01:00", { players: [b, c] });
  const result = run([q, p]).sessions;
  assert.equal(result.length, 1);
  assert.equal(result[0].minutes, 60);
  assert.equal(result[0].elapsed, 150);
  assert.equal(result[0].people.length, 3);
  assert.equal(run([p, play("b", "2025-01-02T01:00:01")]).sessions.length, 2);
});
test("DST gaps and folds distinguish local ambiguity from offset-bearing instants", () => {
  const spring = run([
    play("a", "2025-03-30 01:45"),
    play("b", "2025-03-30 03:15"),
  ]);
  assert.equal(spring.sessions[0].elapsed, 60);
  const fall = run([
    play("a", "2025-10-26T02:55:00+02:00"),
    play("b", "2025-10-26T02:15:00+01:00"),
  ]);
  assert.equal(fall.sessions[0].elapsed, 50);
  assert.deepEqual(
    fall.sessions[0].rows.map((r) => r.id),
    ["a", "b"],
  );
  for (const time of ["2025-03-30T02:30", "2025-10-26T02:30"]) {
    const result = run([play("a", time), play("b", time)]);
    assert.equal(result.sessions.length, 2);
    assert.match(result.sessions[0].rows[0].flags[0], /Ambiguous/);
  }
  const offset = play("a", "2025-12-31T23:30:00Z");
  assert.equal(offset.date, "2026-01-01");
  assert.equal(
    run([offset, play("b", "2026-01-01 01:00")]).sessions[0].elapsed,
    60,
  );
});
test("ties use UUID, overlapping plays keep summed minutes, missing starts never imply midnight", () => {
  const p = play("b", "2025-01-01T10:00"),
    q = play("a", "2025-01-01T10:00", { minutes: 60 });
  const s = run([p, q]).sessions[0];
  assert.equal(s.elapsed, 60);
  assert.equal(s.minutes, 90);
  assert.deepEqual(s.plays, [q, p]);
  assert.ok(s.rows[1].flags.includes("Same start time"));
  const r = run([play("s", "2025-01-01"), play("t", "2025-01-01 00:01")]);
  assert.equal(r.sessions.length, 2);
  assert.equal(r.sessions[1].elapsed, undefined);
});
test("missing duration uses an estimated gap and never invents elapsed minutes", () => {
  const p = play("a", "2025-03-04 10:00", { minutes: 0 });
  const s = run([p, play("b", "2025-03-04 11:30")]).sessions[0];
  assert.equal(s.minutes, 30);
  assert.equal(s.elapsed, undefined);
  assert.ok(s.rows[1].flags.includes("Gap estimated from start"));
  assert.equal(run([p, play("b", "2025-03-04 11:31")]).sessions.length, 2);
});
test("require a known shared human and venue, ignore flagged plays, avoid bridging unrelated plays", () => {
  const p = play("a", "2025-01-01 12:00"),
    q = play("b", "2025-01-01 13:00");
  for (const patch of [
    { players: [c] },
    { players: [{ ...a, anonymous: true }] },
    { place: undefined },
    { place: { id: 8 } },
  ]) {
    assert.equal(
      run([p, play("x", "2025-01-01 12:40", patch), q]).sessions.length,
      3,
    );
  }
  assert.equal(
    run([p, play("x", "2025-01-01 12:40", { ignored: true, place: null }), q])
      .sessions.length,
    1,
  );
});
test("manual corrections retain their UUID anchors and can be restored after replacement", () => {
  const first = play("a", "2025-01-01 12:00"),
    second = play("b", "2025-01-01 13:00"),
    last = play("c", "2025-01-02");
  const split = { action: "split", playUuid: "b" },
    join = { action: "join", playUuid: "c", previousUuid: "b" },
    exclude = { action: "exclude", playUuid: "b" };
  const all = [first, second, last];
  assert.equal(run(all, [split]).sessions.length, 3);
  assert.equal(run(all, [join]).sessions.length, 1);
  assert.deepEqual(run(all, [join, exclude]).excluded, [second]);
  assert.deepEqual(run(all, [join, exclude]).orphaned, [join]);
  assert.deepEqual(run([first, last], [join, split]).orphaned, [join, split]);
  assert.deepEqual(run(all, [join, split]).orphaned, []);
  assert.deepEqual(
    run([...all, play("d", "2025-01-01 18:00")], [join]).orphaned,
    [join],
  );
});
test("weeks, months, years, leap days and streaks follow the local calendar", () => {
  assert.equal(calendarDays("2024-02-01", "Month", "Monday").length, 29);
  assert.equal(calendarDays("2024-02-01", "Year", "Monday").length, 366);
  assert.equal(calendarDays("2024-12-31", "Week", "Monday")[0], "2024-12-30");
  assert.equal(calendarDays("2024-12-31", "Week", "Sunday")[0], "2024-12-29");
  const list = [
    "2024-12-29",
    "2024-12-30",
    "2024-12-30",
    "2025-01-01",
    "2025-01-02",
    "2025-02-28",
  ].map((d, i) => play(String(i), d));
  const streak = activityStreak(list, "2025-01-03", "Day", "Monday");
  assert.equal(streak.current.count, 2);
  assert.equal(streak.best.count, 2);
  assert.equal(
    activityStreak(list, "2025-01-04", "Day", "Monday").current.count,
    0,
  );
  assert.equal(
    activityStreak(list, "2025-01-03", "Week", "Monday").current.count,
    2,
  );
  assert.equal(
    activityStreak(list, "2025-01-03", "Week", "Sunday").current.count,
    1,
  );
  assert.equal(
    activityStreak(list, "2025-03-10", "Month", "Sunday").current.count,
    3,
  );
});
test("group order is immaterial, subset admits guests and exact groups exclude anonymous lineups", () => {
  const rows = [
    [a, b],
    [b, a],
    [a, b, c],
    [a],
    [a, b, { id: 5, anonymous: true }],
  ].map((players, i) => play(String(i), "2024-02-29", { players }));
  assert.deepEqual(
    gamingGroups(rows).map((g) => g.plays.length),
    [2, 1],
  );
  assert.equal(gamingGroups(rows, ["a", "b"])[0].plays.length, 4);
  assert.equal(measure(rows, "Games"), 1);
  assert.equal(measure(rows, "Minutes"), 150);
  assert.equal(measure(rows, "Plays"), 5);
});
test("memories match exact anniversaries, exclude future and ignored records", () => {
  const rows = [
    play("a", "2020-02-29"),
    play("b", "2024-02-29"),
    play("c", "2028-02-29"),
    play("d", "2016-02-29", { ignored: true }),
  ];
  const result = memories(rows, "2028-02-29");
  assert.deepEqual(result.plays, [rows[1], rows[0]]);
  assert.deepEqual(result.anniversaries, [rows[0]]);
  assert.equal(memories(rows, "2025-02-28").plays.length, 0);
});
test("personal streaks count shared wins once and skip ineligible results", () => {
  const game = (winner, shared = false) =>
    play("a", "2024-01-01", {
      results: [
        { player: a, winner },
        { player: b, winner: !winner || shared },
      ],
    });
  const r = winStreak(
    [
      game(true),
      game(true, true),
      game(false),
      game(true),
      play("x", "2024-01-02"),
    ],
    a,
  );
  assert.equal(r.best.length, 2);
  assert.equal(r.current.length, 1);
  assert.equal(r.skipped, 1);
});

test("the last calendar year stays within the four digit date range", () => {
  assert.equal(calendarDays("9999-12-01", "Month", "Monday").length, 31);
  assert.equal(calendarDays("9999-04-04", "Year", "Monday").length, 365);
});

test("calendar view follows the period name, or the length of a custom range", () => {
  const none = { start: "", end: "" };
  assert.equal(calendarMode("All time", none), "Lifetime");
  assert.equal(calendarMode("2025", none), "Year");
  assert.equal(calendarMode("Last 7 days", none), "Week");
  // Early in a month the period is short, but it stays a month.
  assert.equal(
    calendarMode("This month", { start: "2026-12-01", end: "2026-12-02" }),
    "Month",
  );
  assert.equal(calendarMode("Previous year", none), "Year");
  const custom = (start, end) => calendarMode("Custom", { start, end });
  assert.equal(custom("2026-01-01", "2026-01-07"), "Week");
  assert.equal(custom("2026-01-01", "2026-01-31"), "Month");
  assert.equal(custom("2026-01-01", "2026-12-31"), "Year");
  assert.equal(custom("2024-01-01", "2026-12-31"), "Lifetime");
});
test("play result names the winners and you", () => {
  const p = { players: [a, b], winners: [b], game: { id: 1 } };
  assert.equal(playResult(p, 2), "Winner: You");
  assert.equal(
    playResult({ ...p, winners: [a, b] }, 9),
    "Shared win: " + [a, b].map((v) => v.name).join(", "),
  );
  assert.equal(playResult({ ...p, winners: [] }), undefined);
});
