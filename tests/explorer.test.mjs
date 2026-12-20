import test from "node:test";
import assert from "node:assert/strict";
import { fixture } from "./backup.mjs";
import { normalize } from "../src/domain/import.ts";
import {
  explore,
  localExplorer,
  assignCells,
  gameHistory,
  inTab,
} from "../src/domain/explorer.ts";
import { emptyFilters, matchesPlay } from "../src/domain/workspace.ts";

function library(data) {
  return localExplorer(normalize(JSON.stringify(data)));
}
test("a dual title can have multiple independent editions and collection statuses", () => {
  const data = fixture();
  Object.assign(data.games[0], {
    bggYear: 2020,
    designers: ["Test Designer"],
    minPlayerCount: 2,
    maxPlayerCount: 4,
  });
  Object.assign(data.games[0].copies[1], {
    versionName: "Travel",
    statusPrevOwned: 1,
    statusWantToPlay: true,
  });
  const lib = library(data);
  const g = lib.games[0];
  assert.deepEqual(
    [g.base, g.expansion, g.year, g.playerRange],
    [true, true, "2020", "2–4"],
  );
  assert.equal(g.copies[1].edition, "Travel");
  assert.equal(g.copies[0].price, "7.25");
  assert.equal(g.copies[0].uuid, lib.plays[0].copyUuid);
  for (const tab of ["All", "Owned", "Played", "Wishlist"])
    assert.equal(inTab(g, tab, true), true);
  assert.equal(inTab(g, "Unplayed", true), false);
  // Owned includes games that you owned before.
  const sold = { ...g, copies: [{ status: ["Previously owned"] }] };
  assert.equal(inTab(sold, "Owned", false), true);
  const wish = { ...g, copies: [{ status: ["Wishlist"] }] };
  assert.equal(inTab(wish, "Owned", false), false);
});
test("expansion-only use matches filters and is counted once, ignored plays are separate", () => {
  const data = fixture();
  data.plays[0].expansionPlays.push({ gameRefId: 5 });
  data.plays.push({
    ...data.plays[0],
    ignored: true,
    uuid: "00000000-0000-4000-8000-000000000022",
  });
  const { plays, ignored } = library(data);
  assert.equal(ignored.length, 1);
  assert.equal(plays.length, 1);
  assert.equal(plays[0].expansions.length, 1);
  assert.equal(gameHistory(plays).get(5).length, 1);
  const f = { ...emptyFilters(), games: [data.games[1].uuid] };
  assert.ok(matchesPlay(plays[0], f, f));
  assert.equal(plays[0].game.id, 1);
});
test("standings retain unknown and zero values, NPC results and unassigned sheet cells", () => {
  const data = fixture();
  const play = data.plays[0];
  Object.assign(play.playerScores[0], {
    team: "Red",
    role: "Scout",
    rank: 0,
    newPlayer: true,
  });
  Object.assign(play.playerScores[1], { score: null });
  const sheet = JSON.parse(play.scoresheet);
  sheet.rounds[0].rows[0].scores.unresolved = "3";
  sheet.groups = [{ label: "Bonus", rows: [{ label: "Extra", scores: {} }] }];
  play.scoresheet = JSON.stringify(sheet);
  const p = library(data).plays[0];
  assert.equal(p.players.length, 1);
  assert.equal(p.results.length, 2);
  assert.equal(p.results[0].score, "0");
  assert.equal(p.results[0].team, "Red");
  assert.equal(p.results[0].first, true);
  assert.equal(p.results[0].rank, undefined);
  assert.equal(p.results[1].npc, true);
  assert.equal(p.results[1].score, undefined);
  const [blank, round] = p.extras.rows;
  assert.equal(blank.section, "Bonus");
  assert.equal(blank.cells.length, 0);
  assert.equal(round.cells.find((c) => c.position === 0).value, "0");
  assert.equal(round.cells.find((c) => c.position === null).value, "3");
});
test("initial library omits private notes, sheet data, external URLs and image paths", () => {
  const data = fixture();
  data.plays[0].playImages = ["private-file.jpg"];
  data.plays[0].comments = "private-note";
  data.games[0].urlImage = "https://invalid.example/private";
  const normalized = normalize(JSON.stringify(data));
  const summary = explore(normalized);
  assert.equal(summary.plays[0].hasNotes, true);
  assert.doesNotMatch(
    JSON.stringify(summary),
    /private-|invalid.example|Seeds/,
  );
  assert.doesNotMatch(JSON.stringify(normalized), /private-file/);
  const local = localExplorer(normalized);
  assert.equal(local.plays[0].extras.notes, "private-note");
  assert.equal(local.plays[0].extras.photoCount, 1);
});

test("team score sheet cells go to every member of the team", () => {
  const row = (a, b, c) => ({
    section: "Group 1",
    label: "Row",
    cells: [
      { position: null, key: "0", value: a },
      { position: null, key: "1", value: b },
      { position: null, key: "2", value: c },
    ],
  });
  const out = assignCells(
    [row("89", "69", "75")],
    [
      { position: 0, team: "0" },
      { position: 1, team: "0" },
      { position: 2, team: "1" },
      { position: 3, team: "2" },
    ],
  );
  assert.deepEqual(
    [0, 1, 2, 3].map((p) =>
      out[0].cells.filter((c) => c.position === p).map((c) => c.value),
    ),
    [["89"], ["89"], ["69"], ["75"]],
  );
  assert.equal(out[0].cells.filter((c) => c.position === null).length, 0);
  // Without teams the cells stay as they are.
  assert.equal(
    assignCells([row("1", "2", "3")], [{ position: 0 }])[0].cells[0].position,
    null,
  );
});
test("a player keeps the version of its picture in the list, in plays and as me", () => {
  const normalized = normalize(JSON.stringify(fixture()));
  const meId = normalized.meId;
  assert.ok(meId != null);
  const lib = explore({
    ...normalized,
    players: normalized.players.map((p) =>
      p.id === meId ? { ...p, avatar: "10" } : p,
    ),
  });
  assert.equal(lib.me.avatar, "10");
  assert.equal(lib.players.find((p) => p.id === meId).avatar, "10");
  const seen = lib.plays.flatMap((p) => p.players);
  assert.ok(seen.some((p) => p.id === meId));
  assert.ok(seen.every((p) => p.avatar === (p.id === meId ? "10" : undefined)));
  assert.ok(lib.players.every((p) => p.id === meId || p.avatar === undefined));
});
