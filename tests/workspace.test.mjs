import test from "node:test";
import assert from "node:assert/strict";
import { preview, series } from "../src/domain/preview.ts";
import { fixture } from "./backup.mjs";
import {
  catalog,
  search,
  lookup,
  emptyFilters,
  filtersSchema,
  matchesPlay,
  keyFor,
  preferencesSchema,
  defaults,
  dateBounds,
  timestamp,
  playDay,
  dateText,
  numberText,
  chips,
} from "../src/domain/workspace.ts";

test("inclusive calendar ranges handle leap days, week starts and year boundaries", () => {
  const bounds = (period, day = "2024-03-03", week = "Monday") =>
    dateBounds(emptyFilters(period), day, week);
  assert.deepEqual(bounds("Last 7 days"), {
    start: "2024-02-26",
    end: "2024-03-03",
  });
  assert.equal(bounds("Last 7 days", "2025-01-02").start, "2024-12-27");
  assert.equal(bounds("2024").end, "2024-12-31");
  assert.equal(
    filtersSchema.safeParse({
      ...emptyFilters("Custom"),
      start: "2025-02-03",
      end: "2025-02-01",
    }).success,
    false,
  );
});

test("offset timestamps follow the selected time zone while wall clocks stay local", () => {
  assert.equal(playDay("2025-06-01T22:30:00Z", defaults), "2025-06-02");
  assert.equal(playDay("2025-06-01 22:30:00", defaults), "2025-06-01");
  assert.equal(
    timestamp("2025-03-30T01:15:00Z", defaults),
    "30 Mar 2025 · 03:15",
  );
  assert.equal(
    timestamp("2025-03-30 01:15:00", defaults),
    "30 Mar 2025 · 01:15",
  );
  assert.equal(dateText("2024-03-08", defaults), "8 Mar 2024");
  assert.equal(numberText(1234.56, defaults), "1.234,56");
});

test("search includes unplayed titles and folds accents, local preview excludes NPCs from player counts", () => {
  const data = fixture();
  data.locations[0].name = "Café";
  const lib = preview(JSON.stringify(data));
  const items = catalog(lib);
  assert.equal(search(items, "CAFE")[0].kind, "locations");
  assert.equal(search(items, "autumn")[0].kind, "games");
  assert.equal(search(items, "aster")[0].kind, "players");
  assert.equal(lib.plays[0].players.length, 1);
  assert.equal(lib.plays[0].place.name, "Café");
});

test("filters intersect categories, match player sets and reject unknown duration", () => {
  const lib = preview(JSON.stringify(fixture()));
  const play = {
    ...lib.plays[0],
    players: [{ id: 1 }, { id: 2 }],
    teams: true,
  };
  const f = {
    ...emptyFilters("Custom"),
    start: "2025-02-01",
    end: "2025-02-01",
    games: ["local:9", keyFor(play.game)],
    locations: [keyFor(play.place)],
    players: ["local:1"],
    minPlayers: 2,
    maxPlayers: 2,
    minMinutes: 40,
    maxMinutes: 40,
  };
  const match = (patch, session = play) =>
    matchesPlay(session, { ...f, ...patch }, f);
  assert.ok(match({ match: "All", mode: "Teams" }));
  assert.equal(match({ match: "Exact" }), false);
  assert.ok(match({ match: "Exact", players: ["local:2", "local:1"] }));
  assert.ok(match({ players: ["local:1", "local:5"] }));
  assert.equal(match({ match: "All", players: ["local:1", "local:5"] }), false);
  assert.equal(match({ locations: ["local:3"] }), false);
  assert.equal(match({ mode: "Solo" }), false);
  assert.equal(match({ mode: "Cooperative" }), false);
  assert.equal(match({ minMinutes: null }, { ...play, minutes: 0 }), false);
  assert.equal(match({}, { ...play, date: "2025-02-02" }), false);
});

test("presets survive id renumbering and flag missing UUIDs without selecting a new occupant", () => {
  const data = fixture();
  const filters = { ...emptyFilters(), players: [data.players[0].uuid] };
  const preset = { name: "Friends", sample: false, filters };
  assert.ok(
    preferencesSchema.safeParse({ ...defaults, savedFilters: [preset] })
      .success,
  );
  const p = preview(JSON.stringify(data)).plays[0];
  assert.ok(
    matchesPlay(
      { ...p, players: [{ ...data.players[0], id: 99 }] },
      filters,
      filters,
    ),
  );
  assert.equal(
    matchesPlay(
      { ...p, players: [{ ...data.players[1], id: 3 }] },
      filters,
      filters,
    ),
    false,
  );
  assert.equal(
    chips(filters, catalog({ plays: [p] }))[0].label,
    "Missing record",
  );
  for (const patch of [
    { savedFilters: [preset, preset] },
    { savedFilters: [{ ...preset, sample: true }] },
    { timeZone: "Nowhere" },
    { currency: "abc" },
    { unknown: 1 },
  ]) {
    assert.equal(
      preferencesSchema.safeParse({ ...defaults, ...patch }).success,
      false,
    );
  }
  assert.equal(
    filtersSchema.safeParse({ ...filters, minPlayers: 4, maxPlayers: 3 })
      .success,
    false,
  );
});

test("short chart periods include days without plays across months", () => {
  const { plays } = preview(JSON.stringify(fixture()));
  const chart = series(plays, { start: "2025-01-31", end: "2025-02-02" });
  assert.deepEqual(chart.labels, ["31 Jan", "1 Feb", "2 Feb"]);
  assert.deepEqual(
    chart.values.map((v) => v.plays),
    [0, 1, 0],
  );
});

test("the search shows recent items first and facts for each result", () => {
  const me = { id: 1, name: "Sky" },
    leaf = { id: 2, name: "Leaf" },
    guest = { id: 3, name: "Guest", anonymous: true };
  const azul = { id: 10, name: "Azul" },
    root = { id: 11, name: "Root" },
    extra = { id: 12, name: "Riverfolk" },
    unplayed = { id: 13, name: "Zoo" };
  const home = { id: 20, name: "Home" };
  const items = {
    games: [azul, extra, root, unplayed],
    players: [leaf, me],
    locations: [home],
  };
  const plays = [
    { date: "2025-03-02", game: root, expansions: [extra], players: [me] },
    { date: "2025-03-01", game: azul, players: [me, leaf, guest], place: home },
    { date: "2025-02-01", game: root, players: [me, leaf], place: home },
  ];
  const names = (rows) => rows.map((r) => r.item.name);
  // The owner of the library, guests and locations are not recent items.
  assert.deepEqual(names(lookup(items, plays, " ", me)), [
    "Root",
    "Riverfolk",
    "Azul",
    "Leaf",
  ]);
  assert.equal(lookup(items, plays, "", me, 2).length, 2);
  assert.deepEqual(lookup(items, plays, "root", me), [
    { kind: "games", item: root, plays: 2, last: "2025-03-02" },
  ]);
  assert.deepEqual(lookup(items, plays, "zoo", me), [
    { kind: "games", item: unplayed, plays: 0 },
  ]);
  assert.deepEqual(lookup(items, plays, "home", me)[0].plays, 2);
  // Without plays, the dialog shows the full library.
  assert.equal(lookup(items, [], "", me).length, 7);
});
