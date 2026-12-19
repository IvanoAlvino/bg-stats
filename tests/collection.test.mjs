import test from "node:test";
import assert from "node:assert/strict";
import {
  collection,
  costs,
  acquisitions,
  usageIds,
  amountText,
  compareCost,
  priceUnits,
} from "../src/domain/collection.ts";
import { localExplorer } from "../src/domain/explorer.ts";
import { normalize } from "../src/domain/import.ts";
import { keyFor } from "../src/domain/workspace.ts";
import { utilization } from "../src/domain/analytics.ts";
import { fixture } from "./backup.mjs";

const copy = (uuid, patch = {}) => ({ uuid, status: ["Owned"], ...patch });
const game = (id, patch = {}) => ({
  id,
  name: "Title " + id,
  copies: [copy("copy-" + id)],
  ...patch,
});
const base = game(1, {
  base: true,
  copies: [
    copy("one", { price: "24", currency: "EUR" }),
    copy("two"),
    copy("wish", { status: ["Wishlist"] }),
  ],
});
const expansion = game(2, { expansion: true });
const play = (uuid, patch = {}) => ({
  uuid,
  game: base,
  date: "2025-01-01",
  minutes: 60,
  copyUuid: "one",
  ...patch,
});
const data = (games, history = [], selection = history, patch = {}) =>
  collection(games, history, selection, {
    today: "2026-01-01",
    maxUses: 5,
    days: 365,
    games: [],
    ...patch,
  });

test("ownership counts titles once and keeps expansion-only uses distinct from copy links", () => {
  const plays = [play("match", { expansions: [expansion, expansion] })];
  const games = [base, expansion, game(3)];
  const result = data(games, plays);
  assert.equal(result.titles.length, 3);
  assert.equal(result.copies.length, 4);
  assert.equal(result.lists.Expansions.length, 1);
  assert.equal(result.titles[1].primary.length, 0);
  assert.equal(result.titles[1].expansions.length, 1);
  assert.equal(result.titles[1].all.length, 1);
  assert.equal(result.titles[1].copies[0].linked.length, 0);
  assert.equal(result.utilization, 2 / 3);
  const dashboard = utilization(games, plays, [], keyFor);
  assert.equal(
    result.utilization,
    dashboard.used.size / dashboard.owned.length,
  );
  const filtered = data(games, plays, plays, { games: [keyFor(expansion)] });
  assert.equal(filtered.utilization, 1);
  assert.equal(filtered.titles.length, 1);
});
test("the collection holds current and previous copies, each copy once", () => {
  const item = game(1, {
    copies: [
      copy("sold", { status: ["Previously owned"] }),
      copy("both", { status: ["Previously owned", "Owned"] }),
      copy("wish", { status: ["Wishlist"] }),
    ],
  });
  assert.equal(data([item]).copies.length, 2);
  assert.equal(data([game(2, { copies: [] })]).utilization, undefined);
  assert.equal(data([item], [], [], { games: ["missing"] }).titles.length, 0);
});
test("lifetime copy cost excludes ignored, duplicate, unrelated and unlinked plays", () => {
  const plays = [
    play("a"),
    play("a"),
    play("b"),
    play("c"),
    play("d", { copyUuid: undefined }),
    play("e", { copyUuid: "two" }),
    play("f", { ignored: true }),
    play("g", { game: expansion }),
  ];
  const result = data([base], plays, []);
  const [one, two] = result.copies;
  assert.equal(one.linked.length, 3);
  assert.equal(one.perPlay, 8000000n);
  assert.equal(one.perHour, 8000000n);
  assert.equal(two.linked.length, 1);
  assert.equal(two.perPlay, undefined);
  assert.equal(result.utilization, 0);
  assert.equal(result.lists["Never played"].length, 0);
});
test("per hour uses positive recorded minutes and reports coverage", () => {
  const priced = copy("one", { price: "24" });
  const result = costs(priced, [
    play("a"),
    play("b", { minutes: 30 }),
    play("c", { minutes: 0 }),
  ]);
  assert.equal(result.timed, 2);
  assert.equal(result.minutes, 90);
  assert.equal(result.perPlay, 8000000n);
  assert.equal(result.perHour, 16000000n);
  assert.equal(costs(priced, []).perPlay, undefined);
  assert.equal(costs(priced, [play("z", { minutes: 0 })]).perHour, undefined);
  assert.equal(costs(copy("free", { price: "0" }), [play("a")]).perHour, 0n);
});
test("purchase amounts stay exact in their original currencies and unknowns do not become free", () => {
  const copies = [
    copy("a", { price: "99999999999999.999999", currency: " EUR " }),
    copy("b", { price: "0.000001", currency: "eur" }),
    copy("c", { price: "1.25", currency: "USD" }),
    copy("d", { price: "0", currency: "USD" }),
    copy("e"),
    copy("f", { price: "4", currency: " " }),
    copy("g", { price: "-2" }),
  ];
  const { spend } = data([game(1, { copies })]);
  assert.deepEqual(spend, {
    priced: 5,
    free: 1,
    unknown: 2,
    unlabelled: 1,
    totals: [
      ["EUR", { total: 100000000000000000000n, count: 2 }],
      ["USD", { total: 1250000n, count: 2 }],
    ],
  });
  assert.equal(
    amountText(spend.totals[0][1].total, "1.234,56"),
    "100.000.000.000.000,00",
  );
  assert.equal(
    amountText(priceUnits("1234.560002"), "1,234.56"),
    "1,234.560002",
  );
  assert.equal(priceUnits(""), undefined);
});
test("acquisitions use actual dates, inclusive bounds and no inferred ownership timeline", () => {
  const copies = [
    copy("a", { acquired: "2024-02-29" }),
    copy("b", { acquired: "2024-03-01" }),
    copy("c"),
    copy("d", { acquired: "2023-02-28" }),
  ];
  const dataset = data([game(1, { copies })], [play("a")]);
  const result = acquisitions(
    dataset.copies,
    { start: "2024-02-29", end: "2024-03-01" },
    "Month",
  );
  assert.equal(result.undated, 1);
  assert.deepEqual(
    result.periods.map(([key]) => key),
    ["2024-03", "2024-02"],
  );
  assert.equal(
    acquisitions(dataset.copies, { start: "", end: "" }, "Year").periods[0][1]
      .length,
    2,
  );
});
test("inactivity and top-rated underplayed titles use full history, including ties at the cutoff", () => {
  const games = [9, 9, 8, 7, 6, 5].map((rating, i) =>
    game(i, { rating: String(rating) }),
  );
  const plays = [
    play("old", { game: games[0] }),
    play("later", { game: games[1], date: "2025-01-02" }),
    play("older", { game: games[1], date: "2021-01-01" }),
    play("ignored", { game: games[2], ignored: true }),
  ];
  const result = data(games, plays, [], { maxUses: 1 });
  assert.equal(result.lists["Never played"].length, 4);
  assert.equal(result.lists["Unused in selection"].length, 6);
  assert.equal(result.lists.Inactive.length, 1);
  assert.equal(result.threshold, 9);
  assert.equal(result.lists["Highly rated, underplayed"].length, 1);
  assert.equal(
    data(games, plays, [], { days: 364, maxUses: 2 }).lists.Inactive.length,
    2,
  );
});
test("normalized Android copies and expansion links support local insights without new import fields", () => {
  const raw = fixture();
  raw.games[1].copies = [
    {
      uuid: "00000000-0000-4000-8000-000000000019",
      statusOwned: 1,
      metaData: JSON.stringify({ PricePaid: 0, PricePaidCurrency: "USD" }),
    },
  ];
  const library = localExplorer(normalize(JSON.stringify(raw)));
  const result = data(library.games, library.plays);
  assert.equal(result.utilization, 1);
  assert.equal(result.spend.free, 1);
  assert.equal(result.copies[0].perPlay, 7250000n);
  assert.equal(result.copies[1].perPlay, undefined);
  assert.equal(result.copies[0].copy.acquired, "2024-01-03");
});

test("price and rate sorting keeps currencies separate and unknown costs last", () => {
  const copies = [
    copy("u", { currency: "USD", price: "1000" }),
    copy("n"),
    copy("two", { currency: "EUR", price: "12" }),
    copy("one", { currency: "EUR", price: "24" }),
    copy("x", { price: "900" }),
  ];
  const dataset = data(
    [game(1, { copies })],
    [play("a"), play("b"), play("c"), play("d", { copyUuid: "two" })],
  );
  const sorted = (field) =>
    [...dataset.copies]
      .sort((a, b) => compareCost(a, b, field))
      .map((e) => e.copy.uuid);
  assert.deepEqual(sorted("price"), ["one", "two", "u", "n", "x"]);
  assert.deepEqual(sorted("perPlay").slice(0, 2), ["two", "one"]);
});
test("usage refinements return the game ids of their collection list", () => {
  const played = game(1, { rating: "9" }),
    unplayed = game(2, { rating: "8" }),
    wish = game(3, { copies: [copy("w", { status: ["Wishlist"] })] });
  const plays = [play("p", { game: played, copyUuid: "copy-1" })];
  const result = data([played, unplayed, wish], plays);
  assert.deepEqual([...usageIds(result, "Used in selection")], [1]);
  assert.deepEqual([...usageIds(result, "Never played")], [2]);
  assert.deepEqual([...usageIds(result, "Inactive")], [1]);
  assert.deepEqual(
    [...usageIds(result, "Highly rated, underplayed")].sort(),
    [1],
  );
});
