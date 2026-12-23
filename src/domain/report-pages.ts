import type { Report } from "./report.ts";
import type { Options } from "./report-options.ts";
import { xml } from "./spreadsheet.ts";

export type Page = {
  svg: string;
  description: string;
  label: string;
  width: number;
  height: number;
};
/** Background, text, muted text, accent, second accent, panel. */
export const palettes = {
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
// Only picture data goes into a page: never an address that a viewer of the
// file could open.
const embeddable = /^data:image\/(png|jpeg|webp|gif);base64,[a-z0-9+/]+=*$/i;
/**
 * The pages of a report. `images` maps the `pic` of a game or a player to
 * its picture as a data URL. Without a picture, a page shows a generated
 * tile or the first letter of the name.
 */
export function reportPages(
  r: Report,
  options: Options,
  images: ReadonlyMap<string, string> = new Map(),
): Page[] {
  const [bg, ink, muted, accent, alt, panel] = palettes[options.theme];
  const pages: Page[] = [];
  let clips = 0;
  const data = (pic?: string) => {
    const href = pic && images.get(pic);
    return href && embeddable.test(href) ? href : undefined;
  };
  const image = (
    href: string,
    x: number,
    y: number,
    size: number,
    r: number,
  ) => {
    const id = "pic" + clips++;
    return `<clipPath id="${id}"><rect x="${x}" y="${y}" width="${size}" height="${size}" rx="${r}"/></clipPath><image href="${href}" x="${x}" y="${y}" width="${size}" height="${size}" preserveAspectRatio="xMidYMid slice" clip-path="url(#${id})"/>`;
  };
  /** The cover of a game, or a generated tile. */
  const cover = (
    pic: string | undefined,
    x: number,
    y: number,
    size: number,
    i: number,
  ) => {
    const href = data(pic);
    return href ? image(href, x, y, size, size * 0.12) : tile(x, y, size, i);
  };
  /** The picture of a player, or the first letter of the name, in a circle. */
  const face = (
    pic: string | undefined,
    name: string,
    cx: number,
    cy: number,
    radius: number,
  ) => {
    const href = data(pic);
    const ring = circle(cx, cy, radius + 4, bg);
    if (href)
      return ring + image(href, cx - radius, cy - radius, radius * 2, radius);
    return (
      ring +
      circle(cx, cy, radius, panel) +
      `<text x="${cx}" y="${cy + radius * 0.36}" text-anchor="middle" font-family="Arial, sans-serif" font-weight="700" font-size="${Math.round(radius)}" fill="${alt}">${xml(Array.from(name)[0] ?? "?")}</text>`
    );
  };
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
    txt(54, 63, "GAME NIGHT ATLAS    /    " + section.toUpperCase(), 20, accent);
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
          cover(g.pic, 56, dy, 78, i) +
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
  const people = r.players.slice(0, 6);
  const poster = () =>
    add(
      year ? "Poster " + year : "Play poster",
      mast("Play poster") +
        marks +
        txt(54, 174, year || "Time at", 78, ink, 505) +
        txt(54, 260, year ? "in games" : "the table", 78, ink, 550) +
        figures(385) +
        round(54, 461, 790, 2, panel, 0) +
        txt(54, 525, "MOST PLAYED", 21, accent) +
        top(people.length ? 4 : 5, 561) +
        (people.length
          ? txt(54, 1000, "AT THE TABLE", 21, accent) +
            people
              .map((p, i) => {
                const x = 54 + i * 132;
                return (
                  face(p.pic, p.name, x + 30, 1046, 28) +
                  txt(x, 1100, p.name, 16, ink, 122) +
                  txt(x, 1122, count(p.plays, "play"), 14, muted, 122, false)
                );
              })
              .join("")
          : ""),
    );
  function slide(
    kicker: string,
    number: string,
    heading: string,
    detail: string,
    art?: string,
  ) {
    const illustration =
      art ??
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
        data(rank[0].pic) && cover(rank[0].pic, 770, 110, 236, 0),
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
        r.groups[0].pics.some(data)
          ? r.groups[0].pics
              .slice(0, 4)
              .map((pic, i, list) =>
                face(
                  pic,
                  r.groups[0].name.split(" + ")[i] ?? "",
                  1000 - (list.length - 1 - i) * 78,
                  210 + (i % 2) * 70,
                  50,
                ),
              )
              .join("")
          : undefined,
      );
    if (r.baseline?.plays && r.previous)
      slide(
        "Comparison",
        String(s.plays - r.baseline.plays),
        "Change in plays",
        count(r.baseline.plays, "play") + " · " + r.previous,
      );
  } else if (options.format === "Poster") poster();
  return pages;
}
