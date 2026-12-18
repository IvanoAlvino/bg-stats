import test from "node:test";
import assert from "node:assert/strict";
import { strFromU8, unzipSync } from "fflate";
import { emptyFilters } from "../src/domain/workspace.ts";
import {
  initialOptions,
  defaultsPrivacy,
  storedTemplates,
  templatesSchema,
} from "../src/domain/templates.ts";
import { makeReport } from "../src/domain/report.ts";
import { reportPages } from "../src/domain/report-pages.ts";
import { csv, workbook } from "../src/domain/spreadsheet.ts";

const owned = { status: ["Owned"], price: "4321.22" };
const game = { id: 1, name: "</text><script>hidden", copies: [owned] };
const expansion = { id: 2, name: "Desert", copies: [owned, owned] };
const players = [
  { id: 2, name: "Secret" },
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
const source = {
  all: [
    event("2024-02-29"),
    event("2024-01-03", { minutes: 0 }),
    event("2024-02-11", { ignored: true }),
    event("2023-02-28"),
    event("2023-03-01"),
  ],
  games: [game, expansion],
  filters: emptyFilters("2024"),
  options: { ...initialOptions, format: "Yearbook" },
  privacy: defaultsPrivacy,
  today: "2026-03-20",
  weekStart: "Monday",
  cutoff: "2024-02-29",
};
test("annual comparison caps the prior year at the equivalent leap day and skips ignored plays", () => {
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
  assert.equal(r.groups[0].name, "Player 1 + Player 2");
  assert.equal(r.groups[0].plays, 2);
  assert.equal(r.tables.at(-1).rows[0][3], "");
  assert.equal(r.months[0].month, "2024-01");
  assert.equal(makeReport({ ...source, cutoff: "2025-01-01" }).partial, false);
  const slides = reportPages(r, { ...source.options, format: "Wrapped" });
  assert.ok(slides.at(-1).description.includes(r.previous));
  assert.ok(slides.every((p) => p.description.includes("Partial year")));
  assert.ok(!slides.some((p) => p.svg.includes("PEAK MONTH")));
});
test("filters apply to expansion uses and comparisons, collection counts current owned copies", () => {
  const filters = {
    ...source.filters,
    games: ["local:2"],
    players: ["local:2", "local:3"],
    match: "Exact",
    minMinutes: 10,
  };
  const r = makeReport({ ...source, filters });
  assert.equal(r.stats.plays, 1);
  assert.equal(r.baseline.plays, 1);
  assert.deepEqual(r.collection, [{ name: "Desert", copies: 2, uses: 1 }]);
  assert.equal(
    makeReport({ ...source, filters: { ...filters, locations: ["local:9"] } })
      .stats.plays,
    0,
  );
  const options = { ...initialOptions, sections: ["Games", "Players"] };
  const result = makeReport({ ...source, options, filters: emptyFilters() });
  assert.equal(result.previous, undefined);
  assert.deepEqual(
    result.tables.map((t) => t.title),
    options.sections,
  );
});
test("public projection and SVG pages exclude source metadata, protect names and escape labels", () => {
  const r = makeReport(source);
  const pages = reportPages(r, source.options);
  assert.doesNotMatch(
    JSON.stringify([r, pages]),
    /Secret|Cellar|4321\.22|private|keep-secret/,
  );
  const summary = pages.find((p) => p.label === "Summary · 1");
  assert.ok(summary.description.includes(r.previous));
  assert.ok(summary.description.includes("Identified players"));
  assert.match(pages[0].svg, /&lt;\/text&gt;/);
  assert.ok(pages.every((p) => !/<script|<image|href=/.test(p.svg)));
  const masked = makeReport({
    ...source,
    privacy: { names: true, locations: true, hideGames: true },
  });
  assert.doesNotMatch(
    JSON.stringify(masked),
    /Desert|script|private|keep-secret/,
  );
  assert.deepEqual(masked.tables.at(-1).rows[0].slice(1), [
    "Game 1",
    "Secret, Secret",
    "",
    "Cellar",
  ]);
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
test("report pages paginate, yearbooks bound each appendix, large PDFs fail explicitly", () => {
  const r = makeReport(source);
  const t = r.tables.at(-1);
  r.tables = [{ ...t, rows: Array(19).fill(t.rows[0]) }];
  assert.equal(reportPages(r, initialOptions).length, 2);
  assert.match(
    reportPages(r, source.options).at(-1).description,
    /Rows 1–18 of 19/,
  );
  r.tables[0].rows = Array(1441).fill(t.rows[0]);
  assert.throws(() => reportPages(r, initialOptions), /80 pages/);
});
test("templates are bounded, versioned and cannot persist privacy settings or demo IDs", () => {
  const t = {
    version: 1,
    name: "Annual",
    options: source.options,
    filters: source.filters,
  };
  assert.ok(storedTemplates.safeParse([t]).success);
  for (const patch of [
    { version: 2 },
    { privacy: defaultsPrivacy },
    { filters: emptyFilters() },
    { options: { ...initialOptions, sections: [] } },
  ])
    assert.ok(!storedTemplates.safeParse([{ ...t, ...patch }]).success);
  assert.ok(
    !storedTemplates.safeParse([t, { ...t, name: " annual " }]).success,
  );
  const local = [{ ...t, filters: { ...source.filters, games: ["local:1"] } }];
  assert.ok(templatesSchema.safeParse(local).success);
  assert.ok(!storedTemplates.safeParse(local).success);
});
