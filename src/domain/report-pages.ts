import type { Report, Table } from "./report.ts";
import type { Options } from "./templates.ts";
import { xml } from "./spreadsheet.ts";

export type Page = {
  svg: string;
  description: string;
  label: string;
  width: number;
  height: number;
};
const palettes = {
  Midnight: ["#11142e", "#fffaf0", "#c1c1df", "#c2ff87", "#a598ff", "#252949"],
  Paper: ["#fff6df", "#302042", "#68576b", "#a83929", "#6452cb", "#f3e5cb"],
  Forest: ["#063835", "#fff6de", "#bfddd2", "#ffcd77", "#75e2cb", "#154b47"],
};
const count = (n: number, s: string) => n + " " + s + (n === 1 ? "" : "s");
const month = (s: string) =>
  new Date(s + "-01T00:00Z").toLocaleString("en", {
    month: "long",
    timeZone: "UTC",
  });
function fit(s: string, width: number, size: number) {
  let used = 0,
    out = "";
  for (const ch of s) {
    used +=
      size *
      (/^[ ilI.,:|']$/.test(ch)
        ? 0.34
        : /^[0-9a-z–-]$/.test(ch) && !/[mw]/.test(ch)
          ? 0.61
          : /^[A-Z]$/.test(ch) && !/[MW]/.test(ch)
            ? 0.77
            : 1.04);
    if (used > width) return Array.from(out).slice(0, -2).join("") + "…";
    out += ch;
  }
  return s;
}
const round = (
  x: number,
  y: number,
  w: number,
  h: number,
  fill: string,
  r = 18,
) =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}"/>`;
const circle = (x: number, y: number, r: number, color: string) =>
  `<circle cx="${x}" cy="${y}" r="${r}" fill="${color}"/>`;
function txt(
  x: number,
  y: number,
  value: string | number,
  size: number,
  color: string,
  width = 780,
  bold = true,
) {
  if (typeof value === "number")
    size = Math.min(size, Math.floor(width / (String(value).length * 0.62)));
  return `<text x="${x}" y="${y}" font-family="Arial, sans-serif" font-weight="${bold ? 700 : 400}" font-size="${size}" fill="${color}">${xml(fit(String(value), width, size))}</text>`;
}
function dice(
  x: number,
  y: number,
  angle: number,
  size: number,
  n: number,
  fill: string,
  ink: string,
) {
  const dots = [
    [50, 50],
    [26, 26],
    [74, 74],
    [74, 26],
    [26, 74],
    [26, 50],
    [74, 50],
  ];
  return `<g transform="translate(${x} ${y}) rotate(${angle} 50 50) scale(${size / 100})">${round(0, 0, 100, 100, fill, 20)}${dots
    .slice(n % 2 ? 0 : 1, n + (n % 2 ? 0 : 1))
    .map(([a, b]) => circle(a, b, 8, ink))
    .join("")}</g>`;
}
// Original geometric tiles. The only imported content is escaped text.
function tile(x: number, y: number, size: number, i: number) {
  const pairs = [
    ["#f2ab83", "#bc464b"],
    ["#8bdfcd", "#146773"],
    ["#e2cbff", "#6641ad"],
    ["#ffda80", "#cc5525"],
    ["#b4d7ff", "#245996"],
    ["#e7f2a4", "#307057"],
  ];
  const [a, b] = pairs[i % pairs.length];
  const design = [
    circle(65, 30, 17, "#fff4d3") +
      `<path d="M0 80L33 23 54 61 74 42 100 80V100H0Z" fill="${b}"/>`,
    Array.from(
      { length: 5 },
      (_, k) =>
        `<path d="M5 ${k * 14 + 15}Q25 ${k * 14 + 40} 50 ${k * 14 + 16}T95 ${k * 14 + 16}" fill="none" stroke="${b}" stroke-width="8"/>`,
    ).join(""),
    Array.from(
      { length: 8 },
      (_, k) =>
        `<ellipse cx="50" cy="27" rx="8" ry="20" transform="rotate(${45 * k} 50 50)" fill="${b}"/>`,
    ).join("") + circle(50, 50, 12, "#fff4d3"),
    dice(19, 22, -12, 62, 5, b, a),
    Array.from({ length: 16 }, (_, k) =>
      round(
        (k % 4) * 22 + 7,
        Math.floor(k / 4) * 22 + 7,
        20,
        20,
        k % 2 === Math.floor(k / 4) % 2 ? b : "#fff4d3",
        k % 3 ? 2 : 10,
      ),
    ).join(""),
    `<path d="M5 85L30 26 44 59 63 12 95 85Z" fill="${b}"/>` +
      circle(24, 18, 8, "#fff4d3"),
  ];
  return `<g transform="translate(${x} ${y}) scale(${size / 100})">${round(0, 0, 100, 100, a, 0)}${design[i % design.length]}</g>`;
}
export function reportPages(r: Report, options: Options): Page[] {
  const [bg, ink, muted, accent, alt, panel] = palettes[options.theme];
  const pages: Page[] = [];
  const add = (label: string, body: string, width = 900, height = 1200) => {
    const footer =
      txt(
        54,
        height - 38,
        r.period + (r.partial ? "   /   Partial year" : ""),
        18,
        muted,
        width - 190,
        false,
      ) +
      txt(
        width - 110,
        height - 38,
        String(pages.length + 1).padStart(2, "0"),
        18,
        alt,
      );
    const description = Array.from(
      (body + footer).matchAll(/<text [^>]+>(.*?)<\/text>/g),
      (m) => m[1],
    )
      .join(" · ")
      .replaceAll("&lt;", "<")
      .replaceAll("&gt;", ">")
      .replaceAll("&quot;", '"')
      .replaceAll("&apos;", "'")
      .replaceAll("&amp;", "&");
    pages.push({
      label,
      description,
      width,
      height,
      svg: `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><title>${xml(label)}</title>${round(0, 0, width, height, bg, 0)}${body}${footer}</svg>`,
    });
  };
  const mast = (section: string) =>
    txt(54, 63, "BG STATS    /    " + section.toUpperCase(), 20, accent);
  const { stats: s, rank } = r;
  const metrics = [
    [s.plays, "PLAYS"],
    [s.games, "GAMES"],
    [s.days, "ACTIVE DAYS"],
    [s.minutes, "MINUTES"],
  ] as const;
  const figures = (y: number) =>
    metrics
      .map(
        ([n, k], i) =>
          txt(54 + i * 201, y, n, 40, ink, 198) +
          txt(54 + i * 201, y + 31, k, 16, muted),
      )
      .join("");
  const marks =
    dice(670, 88, -16, 142, 5, alt, bg) +
    dice(600, 180, 12, 120, 3, accent, bg);
  const top = (n: number, y: number) =>
    rank
      .slice(0, n)
      .map((g, i) => {
        const dy = y + i * 102;
        return (
          tile(56, dy, 78, i) +
          txt(155, dy + 33, g.name, 28, ink, 530) +
          txt(
            155,
            dy + 65,
            count(g.days, "day") + "  /  " + g.minutes + " min",
            18,
            muted,
            480,
            false,
          ) +
          txt(703, dy + 45, count(g.plays, "play"), 22, accent, 151)
        );
      })
      .join("");
  const year = r.year ?? "";
  const poster = () =>
    add(
      year ? "Yearbook " + year : "Play poster",
      mast(year ? "Yearbook" : "Play poster") +
        marks +
        txt(54, 174, year || "Time at", 78, ink, 505) +
        txt(54, 260, year ? "in games" : "the table", 78, ink, 550) +
        figures(385) +
        round(54, 461, 790, 2, panel, 0) +
        txt(54, 525, "MOST PLAYED", 21, accent) +
        top(5, 561) +
        txt(
          54,
          1110,
          count(s.timed, "play") + " with a recorded duration",
          19,
          muted,
          770,
          false,
        ),
    );
  const collage = () => {
    const games = rank.slice(0, 16),
      cols = games.length <= 4 ? 2 : games.length <= 9 ? 3 : 4;
    const step = 800 / cols;
    const cells = games
      .map((g, i) => {
        const x = 54 + (i % cols) * step,
          y = 205 + Math.floor(i / cols) * step,
          side = step - 12;
        return (
          tile(x, y, side, i) +
          round(x, y + side - 49, side, 49, panel, 0) +
          txt(x + 9, y + side - 28, g.name, 16, ink, side - 12) +
          txt(
            x + 9,
            y + side - 9,
            count(g.plays, "play"),
            13,
            accent,
            side - 12,
            false,
          )
        );
      })
      .join("");
    add(
      "Game collage",
      mast("Game collage") +
        txt(54, 148, "The games we played", 57, ink) +
        cells +
        txt(
          54,
          1076,
          "Top " + games.length + " of " + count(s.games, "game"),
          30,
          ink,
        ) +
        txt(54, 1115, "Ranked by primary plays", 19, muted),
    );
  };
  function slide(
    kicker: string,
    number: string,
    heading: string,
    detail: string,
  ) {
    const illustration =
      dice(799, 155, -14, 155, 5, accent, bg) +
      dice(735, 310, 15, 168, 4, alt, bg);
    add(
      heading + " · " + number,
      mast(year + "   /   " + kicker) +
        illustration +
        txt(
          54,
          235,
          number,
          Math.min(103, Math.floor(920 / number.length)),
          accent,
          685,
        ) +
        txt(54, 342, heading, 56, ink, 670) +
        txt(54, 435, detail, 26, muted, 695, false) +
        round(54, 533, 940, 3, panel, 0),
      1060,
      620,
    );
  }
  if (options.format === "Wrapped") {
    slide(
      "Wrapped",
      String(s.plays),
      "Plays this year",
      count(s.games, "game") + " across " + count(s.days, "active day"),
    );
    if (s.timed)
      slide(
        "Playtime",
        s.minutes + " min",
        "Around the table",
        count(s.timed, "timed play") + " of " + s.plays,
      );
    if (rank[0]?.plays >= 2)
      slide(
        "Most played",
        count(rank[0].plays, "play"),
        rank[0].name,
        count(rank[0].days, "active day") +
          " · " +
          rank[0].minutes +
          " recorded minutes",
      );
    const busiest = [...r.months].sort((a, b) => b.plays - a.plays)[0];
    if (r.months.length > 1 && busiest.plays >= 2)
      slide(
        "Peak month",
        month(busiest.month),
        count(busiest.plays, "play"),
        count(busiest.games, "game") + " on " + count(busiest.days, "day"),
      );
    if (r.groups[0]?.plays >= 2)
      slide(
        "Regular lineup",
        count(r.groups[0].plays, "play"),
        r.groups[0].name,
        count(r.groups[0].games, "game") + " together",
      );
    if (r.baseline?.plays && r.previous)
      slide(
        "Comparison",
        String(s.plays - r.baseline.plays),
        "Change in plays",
        count(r.baseline.plays, "play") + " · " + r.previous,
      );
  } else if (options.format === "Poster") poster();
  else if (options.format === "Collage") collage();
  else if (options.format === "Yearbook") {
    poster();
    for (let n = 0; n < r.months.length; n += 6) {
      add(
        "Months in review",
        mast(year + "   /   Activity") +
          txt(54, 149, "Months in review", 57, ink) +
          r.months
            .slice(n, n + 6)
            .map((m, i) => {
              const y = 202 + i * 153;
              return (
                round(54, y, 792, 135, panel) +
                txt(76, y + 42, month(m.month), 31, accent) +
                txt(
                  76,
                  y + 80,
                  count(m.plays, "play") +
                    "   /   " +
                    count(m.games, "game") +
                    "   /   " +
                    m.minutes +
                    " minutes",
                  21,
                  ink,
                ) +
                txt(
                  76,
                  y + 111,
                  "Most played · " + m.top + " (" + m.times + ")",
                  19,
                  muted,
                  740,
                  false,
                )
              );
            })
            .join(""),
      );
    }
    collage();
  }
  if (options.format === "Report" || options.format === "Yearbook") {
    for (const table of r.tables) {
      const limit =
        options.format === "Yearbook"
          ? 1
          : Math.max(1, Math.ceil(table.rows.length / 18));
      if (limit + pages.length > 80)
        throw Error(
          "PDF exceeds 80 pages. Narrow the period or select fewer sections.",
        );
      for (let n = 0; n < limit; n++)
        add(
          table.title + " · " + (n + 1),
          mast(year ? year + "   /   Yearbook" : "Library report") +
            txt(54, 149, table.title, 56, ink) +
            tableBody(table, n * 18),
        );
    }
  }
  function tableBody(table: Table, start: number) {
    const summary = table.title === "Summary";
    const widths =
      table.title === "Monthly"
        ? [123, 86, 92, 115, 376]
        : summary
          ? table.columns.length === 4
            ? [210, 234, 234, 114]
            : [300, 492]
          : table.title === "Play log"
            ? table.columns.length === 5
              ? [138, 201, 193, 98, 162]
              : [138, 262, 282, 110]
            : table.title === "Collection"
              ? [460, 166, 166]
              : [363, 98, 98, 120, 113];
    const row = (values: (string | number)[], i: number) =>
      values
        .map((v, k) => {
          const x = widths.slice(0, k).reduce((a, b) => a + b, 0);
          const width = widths[k];
          return txt(
            63 + x,
            246 + i * 45,
            v,
            i === 0 ? (summary && k ? 15 : 16) : 18,
            i ? ink : accent,
            width - 11,
            !i,
          );
        })
        .join("");
    return (
      txt(
        54,
        192,
        table.rows.length
          ? "Rows " +
              (start + 1) +
              "–" +
              Math.min(start + 18, table.rows.length) +
              " of " +
              table.rows.length
          : "No matching rows",
        19,
        muted,
      ) +
      row(table.columns, 0) +
      table.rows
        .slice(start, start + 18)
        .map(
          (values, i) =>
            (i % 2 === 0 ? round(54, 262 + i * 45, 792, 43, panel, 6) : "") +
            row(values, i + 1),
        )
        .join("")
    );
  }
  return pages;
}
