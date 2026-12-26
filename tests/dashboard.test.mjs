import test from "node:test";
import assert from "node:assert/strict";
import { emptyFilters, keyFor, dateBounds } from "../src/domain/workspace.ts";
import {
  comparisonBounds,
  firstPlays,
  measures,
  hIndex,
  utilization,
} from "../src/domain/analytics.ts";
import {
  initialDashboard,
  defaultLayout,
  moveWidget,
  addWidget,
  removeWidget,
  phoneSpans,
  dashboardSchema,
  saveDashboardSchema,
  effectiveFilters,
  compareLabel,
  compareOptions,
  periodNames,
  periodPhrase,
  inPeriod,
  comparedKinds,
} from "../src/domain/layout.ts";
import { series } from "../src/domain/preview.ts";

const me = { id: 1, name: "Sky" },
  friend = { id: 2, name: "Leaf" },
  anon = { id: 3, name: "Unknown", anonymous: true };
function play(id, patch = {}) {
  return {
    uuid: "p" + id,
    game: { id, name: "Game " + id },
    players: [me, friend],
    winners: [me],
    minutes: 30,
    date: "2025-01-03",
    ...patch,
  };
}
const stats = (rows, all = rows) => measures(rows, me, firstPlays(all, me));
test("metric populations count plays once and exclude untimed durations", () => {
  const a = play(1),
    b = play(2, { minutes: 60, date: "2025-01-04" }),
    c = play(3, { minutes: 0, expansions: [a.game, b.game] });
  const m = stats([a, b, c]);
  assert.equal(m.plays.value, 3);
  assert.equal(m.days.value, 2);
  assert.equal(m.games.value, 3);
  assert.equal(m.expansions.value, 2);
  assert.deepEqual(m.expansions.rows, [c]);
  assert.equal(m.minutes.value, 90);
  assert.equal(m.mean.value, 45);
  assert.equal(m.mean.note, "Duration recorded for 2 of 3 plays");
  assert.deepEqual(m.minutes.rows, [a, b]);
  assert.equal(stats([c]).minutes.value, null);
  assert.equal(stats([]).winRate.value, null);
  const buckets = series([a, b, c], { start: "2025-01-02", end: "2025-01-04" });
  assert.deepEqual(buckets.groups, [[], [a, c], [b]]);
  assert.deepEqual(
    buckets.values.map((v) => v.minutes),
    [0, 30, 60],
  );
});
test("H-index uses primary titles and includes empty history", () => {
  const history = [6, 4, 3, 1].flatMap((n, i) =>
    Array.from({ length: n }, (_, j) => play(i, { uuid: i + "-" + j })),
  );
  assert.equal(hIndex(history), 3);
  assert.equal(hIndex([]), 0);
  // The plays behind the figure are those of the 3 core games only.
  const rows = stats(history).hIndex.rows;
  assert.equal(rows.length, 6 + 4 + 3);
  assert.ok(rows.every((p) => p.game.id !== 3));
});
test("first recorded games search earlier participation, players exclude anonymous identities", () => {
  const old = play(1, { date: "2024-12-30" });
  const a = play(1),
    b = play(2, { players: [me, anon] }),
    c = play(3, { players: [friend] });
  const m = stats([a, b, c], [a, b, c, old]);
  assert.deepEqual(m.first.rows, [b]);
  assert.equal(m.players.value, 2);
  assert.equal(measures([a], undefined, new Set()).first.value, null);
});
test("personal win rate reports shared wins and excludes unknown, conflicting, team, NPC, solo and cooperative outcomes", () => {
  const tie = play(1, { winners: [me, friend] }),
    loss = play(2, { winners: [friend] });
  const rows = [
    tie,
    loss,
    play(3, { winners: [] }),
    play(4, { coop: true }),
    play(5, { players: [me] }),
    play(6, { teams: true }),
    play(7, { players: [friend, anon] }),
    play(8, { results: [{ npc: true, winner: true }] }),
    play(9, { results: [{ winner: true, rank: 2 }] }),
  ];
  const m = stats(rows).winRate;
  assert.equal(m.value, 50);
  // The plays behind the figure are the wins only.
  assert.deepEqual(m.rows, [tie]);
  assert.equal(m.note, "1 win out of 2 games · 1 shared win");
});
test("utilization counts an owned title once across copies and includes linked expansion uses", () => {
  const owned = { status: ["Owned"] };
  const a = play(1, { expansions: [{ id: 2 }] }),
    b = play(3);
  const games = [
    { id: 1, copies: [owned, owned] },
    { id: 2, copies: [owned] },
    { id: 3, copies: [] },
    { id: 4, copies: [owned] },
  ];
  const value = utilization(games, [a, b], [], keyFor);
  assert.equal(value.owned.length, 3);
  assert.equal(value.used.size, 2);
  assert.deepEqual(value.rows, [a]);
});
test("comparisons clamp leap days, keep custom periods inclusive and mark partial months", () => {
  const bounds = (period, today) =>
    dateBounds(emptyFilters(period), today, "Monday");
  const prior = (period, today) =>
    comparisonBounds(bounds(period, today), period, "Previous period");
  assert.deepEqual(prior("Last 30 days", "2024-03-30"), {
    start: "2024-01-31",
    end: "2024-02-29",
  });
  assert.deepEqual(prior("2025", "2026-02-01"), {
    start: "2024-01-01",
    end: "2024-12-31",
  });
  assert.deepEqual(prior("Last 7 days", "2025-01-02"), {
    start: "2024-12-20",
    end: "2024-12-26",
  });
  assert.deepEqual(
    comparisonBounds(
      { start: "2024-02-29", end: "2024-03-01" },
      "Custom",
      "Last year",
    ),
    { start: "2023-02-28", end: "2023-03-01" },
  );
  assert.equal(prior("All time", "2025-01-01"), undefined);
});
test("a year in progress compares with the same days of the year before", () => {
  const bounds = dateBounds(emptyFilters("2026"), "2026-03-15", "Monday");
  for (const mode of ["Previous period", "Last year"])
    assert.deepEqual(comparisonBounds(bounds, "2026", mode, "2026-03-15"), {
      start: "2025-01-01",
      end: "2025-03-15",
    });
  const leap = dateBounds(emptyFilters("2024"), "2024-02-29", "Monday");
  assert.deepEqual(
    comparisonBounds(leap, "2024", "Previous period", "2024-02-29"),
    { start: "2023-01-01", end: "2023-02-28" },
  );
  const past = dateBounds(emptyFilters("2025"), "2026-03-15", "Monday");
  assert.deepEqual(
    comparisonBounds(past, "2025", "Previous period", "2026-03-15"),
    { start: "2024-01-01", end: "2024-12-31" },
  );
});
test("layout edits are immutable, independent per screen, and require valid references and visible widgets", () => {
  const d = initialDashboard().data;
  const layout = d.layouts[0];
  const next = moveWidget(layout, "phone", 0, 3);
  assert.equal(next.phone[3].id, "plays");
  assert.equal(next.desktop[0].id, "plays");
  assert.equal(layout.phone[0].id, "plays");
  assert.deepEqual(
    removeWidget(addWidget(next, "days", "added"), "added"),
    next,
  );
  assert.ok(dashboardSchema.safeParse(d).success);
  for (const patch of [
    { phone: [] },
    { widgets: layout.widgets.map((w) => ({ ...w, hidden: true })) },
    { desktop: layout.desktop.map((v) => ({ ...v, span: 13 })) },
    { name: " " },
  ]) {
    assert.equal(
      dashboardSchema.safeParse({ ...d, layouts: [{ ...layout, ...patch }] })
        .success,
      false,
    );
  }
  assert.equal(
    dashboardSchema.safeParse({
      ...d,
      layouts: [layout, defaultLayout("copy", "overview")],
    }).success,
    false,
  );
});
test("pins override only selected dimensions and sample identities cannot enter saved layouts", () => {
  const global = {
    ...emptyFilters("2025"),
    mode: "Solo",
    players: ["local:1"],
    minMinutes: 20,
    maxMinutes: 60,
  };
  const pin = { ...emptyFilters(), players: ["local:2"], minMinutes: 90 };
  const applied = effectiveFilters(global, pin);
  assert.equal(applied.period, "2025");
  assert.equal(applied.mode, "Solo");
  assert.deepEqual(applied.players, ["local:2"]);
  assert.equal(applied.maxMinutes, null);
  const state = initialDashboard();
  state.data.layouts[0].widgets[0].pin = pin;
  assert.ok(saveDashboardSchema.safeParse({ ...state, sample: true }).success);
  assert.equal(
    saveDashboardSchema.safeParse({ ...state, sample: false }).success,
    false,
  );
});

test("compare labels follow the period and hide duplicate yearly options", () => {
  assert.deepEqual(compareOptions("2024"), ["Off", "Previous period"]);
  assert.equal(compareLabel("2025", "Previous period"), "Previous year");
  assert.equal(compareLabel("Today", "Last year"), "Same day last year");
  assert.equal(
    compareLabel("Last 30 days", "Previous period"),
    "Previous 30 days",
  );
  assert.equal(compareLabel("Custom", "Previous period"), "Period before");
});
test("saved layouts drop the retired challenge pace widget", () => {
  const data = initialDashboard().data;
  const layout = data.layouts[0];
  const old = {
    ...data,
    layouts: [
      {
        ...layout,
        widgets: [
          ...layout.widgets,
          { id: "pace", kind: "goals", title: "", hidden: false, limit: 5 },
        ],
        desktop: [...layout.desktop, { id: "pace", span: 6 }],
      },
    ],
  };
  const parsed = dashboardSchema.parse(old);
  assert.ok(!parsed.layouts[0].widgets.some((w) => w.kind === "goals"));
  assert.ok(!parsed.layouts[0].desktop.some((w) => w.id === "pace"));
  assert.equal(parsed.layouts[0].widgets.length, layout.widgets.length);
});
test("saved layouts drop retired companions widgets", () => {
  const data = initialDashboard().data;
  const layout = data.layouts[0];
  const old = {
    ...data,
    layouts: [
      {
        ...layout,
        widgets: [
          ...layout.widgets,
          {
            id: "companions",
            kind: "companions",
            title: "",
            hidden: false,
            limit: 5,
          },
        ],
        desktop: [...layout.desktop, { id: "companions", span: 3 }],
        tablet: [...layout.tablet, { id: "companions", span: 3 }],
        phone: [...layout.phone, { id: "companions", span: 1 }],
      },
    ],
  };
  const parsed = dashboardSchema.parse(old);
  assert.ok(!parsed.layouts[0].widgets.some((w) => w.kind === "companions"));
  assert.equal(parsed.layouts[0].desktop.length, layout.desktop.length);
  const only = {
    ...data,
    layouts: [
      {
        id: "main",
        name: "Mine",
        widgets: [
          { id: "c", kind: "companions", title: "", hidden: false, limit: 5 },
        ],
        desktop: [{ id: "c", span: 3 }],
        tablet: [{ id: "c", span: 3 }],
        phone: [{ id: "c", span: 1 }],
      },
    ],
  };
  assert.equal(dashboardSchema.parse(only).layouts[0].name, "Mine");
});

test("period names use year numbers, name custom ranges and follow the compare mode", () => {
  assert.deepEqual(
    periodNames(
      "2025",
      "Previous period",
      { start: "2025-01-01", end: "2025-12-31" },
      { start: "2024-01-01", end: "2024-12-31" },
    ),
    { now: "2025", then: "2024" },
  );
  assert.deepEqual(
    periodNames("Custom", "Previous period", {
      start: "2025-03-01",
      end: "2025-03-10",
    }),
    {
      now: "Selected period",
      then: "Period before",
    },
  );
});

test("period phrases read as plain words", () => {
  const date = (d) => d;
  assert.equal(periodPhrase("All time", {}, date), "at least once");
  assert.equal(periodPhrase("2025", {}, date), "in 2025");
  assert.equal(periodPhrase("Last 30 days", {}, date), "in the last 30 days");
  assert.equal(
    periodPhrase("Custom", { start: "2025-03-01", end: "2025-03-10" }, date),
    "between 2025-03-01 and 2025-03-10",
  );
});

test("compared periods read as plain words inside a sentence", () => {
  assert.equal(inPeriod("Previous week"), "in the previous week");
  assert.equal(inPeriod("Same month last year"), "in the same month last year");
  assert.equal(inPeriod("October 2026"), "in October 2026");
  assert.equal(inPeriod("2025"), "in 2025");
  assert.equal(inPeriod("Yesterday"), "yesterday");
});

test("while comparing, the board keeps only cards that compare two periods", () => {
  assert.deepEqual(comparedKinds, [
    "plays",
    "minutes",
    "days",
    "games",
    "first",
    "winRate",
    "trend",
    "top",
    "usage",
  ]);
});
test("utilization of a compared period counts only the titles played in it", () => {
  const owned = { status: ["Owned"] };
  const games = [
    { id: 1, copies: [owned] },
    { id: 2, copies: [owned] },
  ];
  const now = utilization(games, [play(1), play(2)], [], keyFor);
  const before = utilization(games, [play(1, { uuid: "old" })], [], keyFor);
  assert.equal(now.used.size, 2);
  assert.equal(before.used.size, 1);
  assert.equal(before.owned.length, 2);
});

test("number cards share a row on a phone and leave no holes", () => {
  assert.deepEqual(
    phoneSpans(["plays", "games", "minutes", "winRate"]),
    [1, 1, 1, 1],
  );
  // The last card of an odd group uses the full row.
  assert.deepEqual(
    phoneSpans(["plays", "games", "minutes", "trend", "top"]),
    [1, 1, 2, 2, 2],
  );
  assert.deepEqual(
    phoneSpans(["plays", "trend", "games", "mean"]),
    [2, 2, 1, 1],
  );
  assert.deepEqual(phoneSpans(["plays", "games"], true), [2, 2]);
  assert.deepEqual(phoneSpans([]), []);
});
