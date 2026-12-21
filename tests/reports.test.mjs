import test from "node:test";
import assert from "node:assert/strict";
import { strFromU8, unzipSync } from "fflate";
import { initialOptions, readOptions } from "../src/domain/report-options.ts";
import { makeReport, playYears } from "../src/domain/report.ts";
import { reportPages } from "../src/domain/report-pages.ts";
import { csv, workbook } from "../src/domain/spreadsheet.ts";
import { coverBytes, coverSource, coverLimit } from "../src/domain/covers.ts";

const owned = { status: ["Owned"], price: "4321.22" };
const thumb = "https://cf.geekdo-images.com/a__thumb/img/x=/pic1.jpg";
const game = {
  id: 1,
  name: "</text><script>hidden",
  copies: [owned],
  thumb,
};
const expansion = { id: 2, name: "Desert", copies: [owned, owned] };
const players = [
  {
    id: 2,
    name: "Secret",
    uuid: "4b0c6e3e-0000-4000-8000-000000000002",
    avatar: "v1",
  },
  { id: 3, name: "Secret" },
];
const event = (date, patch = {}) => ({
  uuid: "private-uuid-" + date,
  date,
  minutes: 41,
  game,
  players,
  place: { id: 5, name: "Cellar" },
  notes: "keep-secret",
  photo: "https://private.invalid",
  expansions: [expansion],
  ...patch,
});
const options = { ...initialOptions, year: "2024" };
const source = {
  all: [
    event("2024-02-29"),
    event("2024-01-03", { minutes: 0 }),
    event("2024-02-11", { ignored: true }),
    event("2023-02-28"),
    event("2023-03-01"),
  ],
  games: [game, expansion],
  options,
  covers: true,
  today: "2026-03-20",
  weekStart: "Monday",
  cutoff: "2024-02-29",
};
const png = "data:image/png;base64,iVBORw0KGgo=";
test("a year compares with the same days of the year before and skips ignored plays", () => {
  const r = makeReport(source);
  assert.equal(r.partial, true);
  assert.equal(r.previous, "2023-01-01 – 2023-02-28");
  assert.equal(r.baseline.plays, 1);
  assert.deepEqual(r.stats, {
    plays: 2,
    games: 1,
    players: 2,
    days: 2,
    timed: 1,
    minutes: 41,
  });
  assert.deepEqual(r.tables[0].rows[0], ["Plays", 2, 1, 1]);
  assert.equal(r.groups[0].name, "Secret + Secret");
  assert.equal(r.groups[0].plays, 2);
  assert.equal(r.tables.at(-1).rows[0][3], "");
  assert.equal(r.months[0].month, "2024-01");
  assert.equal(makeReport({ ...source, cutoff: "2025-01-01" }).partial, false);
  const slides = reportPages(r, options);
  assert.ok(slides.at(-1).description.includes(r.previous));
  assert.ok(slides.every((p) => p.description.includes("Partial year")));
  assert.ok(!slides.some((p) => p.svg.includes("PEAK MONTH")));
});
test("all time has no comparison, every table and the collection of owned copies", () => {
  const r = makeReport({
    ...source,
    options: { ...options, format: "Data", span: "All" },
  });
  assert.equal(r.previous, undefined);
  assert.equal(r.stats.plays, 4);
  assert.deepEqual(
    r.tables.map((t) => t.title),
    [
      "Summary",
      "Monthly",
      "Games",
      "Players",
      "Groups",
      "Collection",
      "Play log",
    ],
  );
  assert.deepEqual(
    r.collection.map((g) => [g.name, g.copies, g.uses]),
    [
      ["</text><script>hidden", 1, 4],
      ["Desert", 2, 4],
    ],
  );
  assert.equal(r.tables.at(-1).columns.at(-1), "Location");
  assert.equal(r.tables.at(-1).rows[0].at(-1), "Cellar");
});
test("the last year with plays is the default year, Wrapped is always one year", () => {
  assert.deepEqual(playYears(source.all, source.today), {
    first: "2023",
    last: "2024",
  });
  const r = makeReport({
    ...source,
    options: { ...initialOptions, span: "All" },
    cutoff: undefined,
  });
  assert.equal(r.year, "2024");
  assert.deepEqual(readOptions({ format: "Yearbook" }), initialOptions);
  assert.deepEqual(readOptions(options), options);
});
test("covers and player pictures follow the cover setting and Share-safe", () => {
  const r = makeReport(source);
  assert.equal(r.rank[0].pic, thumb);
  assert.equal(
    r.players[0].pic,
    "/api/players/" + players[0].uuid + "/avatar?v=v1",
  );
  assert.equal(r.players[1].pic, undefined);
  assert.equal(r.tables.find((t) => t.title === "Games").pics[0], thumb);
  const off = makeReport({ ...source, covers: false });
  assert.equal(off.rank[0].pic, undefined);
  const safe = makeReport({
    ...source,
    options: { ...options, shareSafe: true },
  });
  assert.ok(safe.players.every((p) => !p.pic));
  assert.ok(safe.groups[0].pics.every((p) => !p));
  assert.doesNotMatch(JSON.stringify(safe), /Secret|Cellar|avatar/);
  assert.deepEqual(safe.tables.at(-1).rows[0].slice(1), [
    "</text><script>hidden",
    "Player 1, Player 2",
    "",
  ]);
});
test("pages embed only picture data, never an address, and escape labels", () => {
  const r = makeReport(source);
  const images = new Map([
    [thumb, png],
    [r.players[0].pic, png],
    [r.players[1]?.pic ?? "none", "https://other.invalid/x.png"],
  ]);
  for (const format of ["Wrapped", "Poster"]) {
    const pages = reportPages(r, { ...options, format }, images);
    const svg = pages
      .map((p) => p.svg)
      .join("")
      .replaceAll('xmlns="http://www.w3.org/2000/svg"', "");
    assert.match(svg, /<image href="data:image\/png;base64,/);
    assert.doesNotMatch(svg, /<script|https?:|\/api\/|private|keep-secret/);
    assert.doesNotMatch(
      svg.replaceAll(/<image href="data:image\/png;base64,[^"]+"/g, ""),
      /href=/,
    );
    assert.match(svg, /&lt;\/text&gt;/);
  }
  const plain = reportPages(r, { ...options, format: "Poster" });
  assert.ok(plain.every((p) => !/<image|href=/.test(p.svg)));
  assert.deepEqual(reportPages(r, { ...options, format: "Data" }), []);
});
test("CSV guards formula prefixes, Excel stores untrusted text as literal inline strings", () => {
  const t = {
    title: "Games",
    columns: ["Game", "Change"],
    rows: [
      "\t=1+2",
      '\n+test,"a"',
      "\u200b@abc",
      " -1",
      "＝abc",
      "</t><f>CMD",
    ].map((s) => [s, -1]),
  };
  const text = csv(t);
  assert.match(text, /"'=1\+2",-1\r\n/);
  assert.match(text, /"'\+test,""a""",-1/);
  assert.equal(text.match(/"'/g).length, 5);
  const files = unzipSync(workbook([t, { ...t, title: "Players" }]));
  const xml = strFromU8(files["xl/worksheets/sheet1.xml"]);
  assert.ok(files["xl/worksheets/sheet2.xml"]);
  assert.match(xml, /<c t="inlineStr"><is><t>=1\+2<\/t>/);
  assert.match(xml, /<v>-1<\/v>/);
  assert.doesNotMatch(xml, /<f>|hyperlink/);
});
test("the cover route reads only BGG covers of a picture type and size", async () => {
  assert.ok(coverSource(thumb));
  for (const bad of [
    null,
    "http://cf.geekdo-images.com/a.jpg",
    "https://cf.geekdo-images.com.evil.invalid/a.jpg",
    "https://user@cf.geekdo-images.com/a.jpg",
    "https://cf.geekdo-images.com:8443/a.jpg",
    "https://localhost/a.jpg",
    "not a url",
  ])
    assert.equal(coverSource(bad), null);
  const ok = await coverBytes(
    new Response(new Uint8Array([1, 2, 3]), {
      headers: { "Content-Type": "image/jpeg" },
    }),
  );
  assert.deepEqual([...ok.bytes], [1, 2, 3]);
  assert.equal(
    await coverBytes(
      new Response("<svg/>", { headers: { "Content-Type": "image/svg+xml" } }),
    ),
    null,
  );
  assert.equal(
    await coverBytes(
      new Response(new Uint8Array(coverLimit + 1), {
        headers: { "Content-Type": "image/png" },
      }),
    ),
    null,
  );
  assert.equal(
    await coverBytes(
      new Response("x", {
        status: 404,
        headers: { "Content-Type": "image/png" },
      }),
    ),
    null,
  );
});
