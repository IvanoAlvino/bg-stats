import { unzipSync } from "fflate";

// The BGG rank data dump (boardgamegeek.com/data_dumps/bg_ranks): one CSV row
// for each game, with its overall rank, ratings and one rank per category.
// The user downloads it; this module only reads the file they upload.

export class InvalidRanks extends Error {}

export type Ranking = {
  bggId: number;
  name: string;
  year?: number;
  rank?: number;
  average?: number;
  bayesAverage?: number;
  usersRated: number;
  expansion: boolean;
  categories: Record<string, number>;
};

const labels: Record<string, string> = {
  abstracts: "Abstract",
  cgs: "Customizable",
  childrensgames: "Children’s",
  familygames: "Family",
  partygames: "Party",
  strategygames: "Strategy",
  thematic: "Thematic",
  wargames: "War",
};
export const categoryLabel = (key: string) => labels[key] ?? key;

// RFC 4180: quoted fields may hold commas, doubled quotes and line breaks.
export function parseCsv(text: string) {
  const rows: string[][] = [];
  let row: string[] = [],
    field = "",
    quoted = false,
    i = text.charCodeAt(0) === 0xfeff ? 1 : 0;
  for (; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch !== '"') field += ch;
      else if (text[i + 1] === '"') {
        field += '"';
        i++;
      } else quoted = false;
    } else if (ch === '"') {
      if (field)
        throw new InvalidRanks(
          "Unexpected quote in row " + (rows.length + 1) + ".",
        );
      quoted = true;
    } else if (ch === ",") {
      row.push(field);
      field = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      row.push(field);
      if (row.length > 1 || row[0]) rows.push(row);
      row = [];
      field = "";
    } else field += ch;
  }
  if (quoted) throw new InvalidRanks("A quoted field is not closed.");
  row.push(field);
  if (row.length > 1 || row[0]) rows.push(row);
  return rows;
}

const whole = (v: string) => (/^\d{1,10}$/.test(v) ? Number(v) : undefined);
const decimal = (v: string) =>
  /^\d{1,3}(?:\.\d{1,8})?$/.test(v) ? Number(v) : undefined;
const required = ["id", "name", "rank", "average", "bayesaverage"];

export function parseRanks(text: string) {
  const [header, ...lines] = parseCsv(text);
  if (!header) throw new InvalidRanks("The file is empty.");
  const names = header.map((h) => h.trim().toLowerCase());
  const missing = required.filter((r) => !names.includes(r));
  if (missing.length)
    throw new InvalidRanks(
      "This is not a BGG rank file. Missing columns: " +
        missing.join(", ") +
        ".",
    );
  const at = (key: string) => names.indexOf(key);
  const categories = names
    .map((n, i) => [n.replace(/_rank$/, ""), i] as const)
    .filter(
      ([key, i]) => names[i] !== "rank" && names[i].endsWith("_rank") && key,
    );
  const seen = new Set<number>();
  const rows: Ranking[] = [];
  lines.forEach((cells, n) => {
    if (cells.length !== names.length)
      throw new InvalidRanks(
        "Row " + (n + 2) + " has the wrong number of columns.",
      );
    const id = whole(cells[at("id")]);
    if (!id || id > 2147483647)
      throw new InvalidRanks("Row " + (n + 2) + " has an invalid game ID.");
    if (seen.has(id))
      throw new InvalidRanks("Game ID " + id + " appears twice.");
    seen.add(id);
    const positive = (v?: number) => (v ? v : undefined);
    const ranks: Record<string, number> = {};
    for (const [key, i] of categories) {
      const r = positive(whole(cells[i]));
      if (r) ranks[key] = r;
    }
    rows.push({
      bggId: id,
      name: cells[at("name")].trim().slice(0, 512) || "Untitled",
      year:
        at("yearpublished") >= 0
          ? positive(whole(cells[at("yearpublished")]))
          : undefined,
      rank: positive(whole(cells[at("rank")])),
      average: positive(decimal(cells[at("average")])),
      bayesAverage: positive(decimal(cells[at("bayesaverage")])),
      usersRated:
        at("usersrated") >= 0 ? (whole(cells[at("usersrated")]) ?? 0) : 0,
      expansion: at("is_expansion") >= 0 && cells[at("is_expansion")] === "1",
      categories: ranks,
    });
  });
  if (!rows.length) throw new InvalidRanks("The file has no games.");
  return rows;
}

// Accept the ZIP as BGG serves it, or the CSV inside it.
export function unpackRanks(bytes: Uint8Array) {
  let data = bytes;
  if (bytes[0] === 0x50 && bytes[1] === 0x4b) {
    let files: Record<string, Uint8Array>;
    try {
      files = unzipSync(bytes, {
        filter: (f) =>
          /\.csv$/i.test(f.name) &&
          !f.name.startsWith("__MACOSX/") &&
          f.originalSize <= 256 * 1024 * 1024,
      });
    } catch {
      throw new InvalidRanks("The ZIP file is damaged.");
    }
    const csv = Object.values(files);
    if (csv.length !== 1)
      throw new InvalidRanks("The ZIP file must contain exactly one CSV file.");
    data = csv[0];
  }
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(data);
  } catch {
    throw new InvalidRanks("Expected a UTF-8 CSV file.");
  }
}

// boardgames_ranks_2026-12-18.zip → 2026-12-18
export function fileDate(name: string) {
  const m = /(\d{4})-(\d{2})-(\d{2})/.exec(name);
  if (!m) return undefined;
  return validDay(m[0]);
}
export function validDay(day: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return undefined;
  const d = new Date(day + "T00:00:00Z");
  return !isNaN(d.getTime()) && d.toISOString().slice(0, 10) === day
    ? day
    : undefined;
}

export type RankStatus = {
  observedOn: string;
  uploadedAt: string;
  rows: number;
  fileName: string;
} | null;
export type Community = {
  rank?: number;
  average?: number;
  bayesAverage?: number;
  usersRated: number;
  categories: Record<string, number>;
  observedOn: string;
  history: { observedOn: string; rank?: number; average?: number }[];
};
