import { z } from "zod";
import type { Library, Play, Player } from "./preview";

export const periods = [
  "All time",
  "Today",
  "This week",
  "This month",
  "This quarter",
  "This year",
  "Last 7 days",
  "Last 30 days",
  "Last 90 days",
  "Last 365 days",
  "Previous month",
  "Previous year",
  "Custom",
] as const;
export const dimensions = ["games", "players", "locations"] as const;
export type Dimension = (typeof dimensions)[number];
export type Catalog = Record<Dimension, Player[]>;
export const keyFor = (item: Player) => item.uuid ?? `local:${item.id}`;
const ids = z
  .array(z.union([z.guid(), z.string().regex(/^local:-?\d+$/)]))
  .max(100)
  .refine((ids) => new Set(ids).size === ids.length, "Duplicate selection.");
const rangeValue = z.int().min(1).max(1000000).nullable();
const filtersSchema = z
  .strictObject({
    period: z.union([z.enum(periods), z.string().regex(/^\d{4}$/)]),
    start: z.union([z.iso.date(), z.literal("")]),
    end: z.union([z.iso.date(), z.literal("")]),
    games: ids,
    players: ids,
    locations: ids,
    match: z.enum(["Any", "All", "Exact"]),
    minPlayers: rangeValue,
    maxPlayers: rangeValue,
    minMinutes: rangeValue,
    maxMinutes: rangeValue,
    mode: z.enum(["Any", "Cooperative", "Competitive", "Teams", "Solo"]),
  })
  .refine(
    (f) => f.period !== "Custom" || !!(f.start && f.end && f.start <= f.end),
    "Choose a valid date range.",
  )
  .refine(
    (f) => !f.minPlayers || !f.maxPlayers || f.minPlayers <= f.maxPlayers,
    "Check the player count range.",
  )
  .refine(
    (f) => !f.minMinutes || !f.maxMinutes || f.minMinutes <= f.maxMinutes,
    "Check the duration range.",
  );
export { filtersSchema };
export type Filters = z.infer<typeof filtersSchema>;
export function emptyFilters(period = "All time"): Filters {
  return {
    period,
    start: "",
    end: "",
    games: [],
    players: [],
    locations: [],
    match: "Any",
    minPlayers: null,
    maxPlayers: null,
    minMinutes: null,
    maxMinutes: null,
    mode: "Any",
  };
}

export const dateFormats = [
  "DD/MM/YYYY",
  "MM/DD/YYYY",
  "YYYY-MM-DD",
  "D MMM YYYY",
] as const;
export const numberFormats = ["1.234,56", "1,234.56", "1 234,56"] as const;
const currencies = new Set(Intl.supportedValuesOf("currency"));
const timeZones = new Set(["UTC", ...Intl.supportedValuesOf("timeZone")]);
export const preferencesSchema = z.strictObject({
  theme: z.enum(["dark", "light"]),
  collapsed: z.boolean(),
  covers: z.boolean(),
  dateFormat: z.enum(dateFormats),
  clock: z.enum(["12h", "24h"]),
  weekStart: z.enum(["Monday", "Sunday"]),
  timeZone: z.string().refine((v) => timeZones.has(v)),
  currency: z.string().refine((v) => currencies.has(v)),
  numberFormat: z.enum(numberFormats),
  favorites: z
    .array(z.union([z.guid(), z.string().regex(/^local:\d+$/)]))
    .max(1500),
  savedFilters: z
    .array(
      z.strictObject({
        name: z
          .string()
          .trim()
          .min(1)
          .max(50)
          .regex(/^[^\x00-\x1f]+$/),
        sample: z.boolean(),
        filters: filtersSchema,
      }),
    )
    .max(60)
    .refine((list) =>
      [true, false].every(
        (sample) => list.filter((p) => p.sample === sample).length <= 30,
      ),
    )
    .refine(
      (list) =>
        new Set(list.map((p) => p.sample + ":" + p.name.toLowerCase())).size ===
        list.length,
    )
    .refine((list) =>
      list.every((p) =>
        dimensions.every((kind) =>
          p.filters[kind].every((id) => id.startsWith("local:") === p.sample),
        ),
      ),
    ),
});
export type Preferences = z.infer<typeof preferencesSchema>;
export const defaults: Preferences = {
  theme: "dark",
  collapsed: false,
  covers: true,
  dateFormat: "DD/MM/YYYY",
  clock: "24h",
  weekStart: "Monday",
  timeZone: "Europe/Rome",
  currency: "EUR",
  numberFormat: "1.234,56",
  favorites: [],
  savedFilters: [],
};
export function numberText(n: number, p: Preferences) {
  return n
    .toLocaleString(
      p.numberFormat === "1,234.56"
        ? "en-US"
        : p.numberFormat === "1.234,56"
          ? "de-DE"
          : "fr-FR",
    )
    .replaceAll("\u202f", " ");
}
export function dateText(day: string, p: Preferences) {
  const [y, m, d] = day.slice(0, 10).split("-");
  if (p.dateFormat === "DD/MM/YYYY") return [d, m, y].join("/");
  if (p.dateFormat === "MM/DD/YYYY") return [m, d, y].join("/");
  if (p.dateFormat === "YYYY-MM-DD") return [y, m, d].join("-");
  return new Date(day.slice(0, 10) + "T12:00Z").toLocaleDateString("en-GB", {
    dateStyle: "medium",
    timeZone: "UTC",
  });
}
const dayFormats = new Map<string, Intl.DateTimeFormat>();
export function dayInZone(instant: Date, p: Preferences) {
  let format = dayFormats.get(p.timeZone);
  if (!format) {
    format = new Intl.DateTimeFormat("sv-SE", {
      timeZone: p.timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    });
    dayFormats.set(p.timeZone, format);
  }
  return format.format(instant);
}
// Source plays are wall-clock records. Only convert timestamps carrying an explicit offset.
export function playDay(value: string, p: Preferences) {
  if (!/(?:Z|[+-]\d\d:\d\d)$/.test(value)) return value.slice(0, 10);
  const instant = new Date(value.replace(" ", "T"));
  return Number.isNaN(instant.getTime())
    ? value.slice(0, 10)
    : dayInZone(instant, p);
}
export function timestamp(value: string, p: Preferences) {
  const day = dateText(playDay(value, p), p);
  if (value.length <= 10) return day;
  const zoned = /(?:Z|[+-]\d\d:\d\d)$/.test(value);
  const time = new Date(value.replace(" ", "T") + (zoned ? "" : "Z"));
  if (isNaN(time.getTime())) return day;
  return (
    day +
    " · " +
    time.toLocaleTimeString(p.clock === "12h" ? "en-US" : "en-GB", {
      hour: "2-digit",
      minute: "2-digit",
      hour12: p.clock === "12h",
      timeZone: zoned ? p.timeZone : "UTC",
    })
  );
}

export function dateBounds(
  f: Filters,
  today: string,
  weekStart: Preferences["weekStart"],
) {
  const date = new Date(today + "T00:00Z");
  const y = date.getUTCFullYear(),
    m = date.getUTCMonth(),
    d = date.getUTCDate();
  const at = (month: number, day = 1) =>
    new Date(Date.UTC(y, month, day)).toISOString().slice(0, 10);
  const current = (start: string) => ({ start, end: today });
  if (/^\d{4}$/.test(f.period))
    return { start: f.period + "-01-01", end: f.period + "-12-31" };
  switch (f.period) {
    case "Custom":
      return { start: f.start, end: f.end };
    case "Today":
      return current(today);
    case "This week":
      return current(
        at(m, d - ((date.getUTCDay() + (weekStart === "Monday" ? 6 : 0)) % 7)),
      );
    case "This month":
      return current(at(m));
    case "This quarter":
      return current(at(m - (m % 3)));
    case "This year":
      return current(at(0));
    case "Previous month":
      return { start: at(m - 1), end: at(m, 0) };
    case "Previous year":
      return { start: at(-12), end: at(0, 0) };
    case "All time":
      return { start: "", end: "" };
    default:
      return current(at(m, d + 1 - Number(f.period.split(" ")[1])));
  }
}
export function catalog(library: Library): Catalog {
  const unique = (items: Player[]) =>
    Array.from(
      new Map(items.map((item) => [keyFor(item), item])).values(),
    ).sort((a, b) => a.name.localeCompare(b.name, "en"));
  return {
    games: unique(library.games ?? library.plays.map((p) => p.game)),
    players: unique(library.players ?? library.plays.flatMap((p) => p.players)),
    locations: unique(
      library.locations ??
        library.plays.flatMap((p) => (p.place ? [p.place] : [])),
    ),
  };
}
export function matchesPlay(
  p: Play,
  f: Filters,
  bounds: { start: string; end: string },
) {
  const day = p.date.slice(0, 10);
  if (day < bounds.start || (bounds.end && day > bounds.end)) return false;
  if (
    f.games.length &&
    !f.games.includes(keyFor(p.game)) &&
    !p.expansions?.some((g) => f.games.includes(keyFor(g)))
  )
    return false;
  if (
    f.locations.length &&
    (!p.place || !f.locations.includes(keyFor(p.place)))
  )
    return false;
  const count = p.players.length;
  if (
    (f.minPlayers && count < f.minPlayers) ||
    (f.maxPlayers && count > f.maxPlayers)
  )
    return false;
  if (
    (f.minMinutes || f.maxMinutes) &&
    (!p.minutes ||
      p.minutes < (f.minMinutes ?? 0) ||
      p.minutes > (f.maxMinutes ?? Infinity))
  )
    return false;
  if (
    (f.mode === "Solo" && count !== 1) ||
    (f.mode === "Teams" && !p.teams) ||
    (f.mode === "Cooperative" && !p.coop) ||
    (f.mode === "Competitive" && (p.coop || count < 2))
  )
    return false;
  if (f.players.length) {
    const present = new Set(p.players.map(keyFor));
    if (f.match === "Any") return f.players.some((id) => present.has(id));
    if (f.match === "Exact" && present.size !== f.players.length) return false;
    return f.players.every((id) => present.has(id));
  }
  return true;
}
export function normalizeSearch(text: string) {
  return text.trim().normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
}
export function search(catalog: Catalog, query: string) {
  const term = normalizeSearch(query);
  return dimensions.flatMap((kind) =>
    catalog[kind]
      .filter((item) => normalizeSearch(item.name).includes(term))
      .map((item) => ({ kind, item })),
  );
}
export function chips(
  f: Filters,
  items: Catalog,
  prefs: Preferences = defaults,
) {
  const parts: { label: string; clear: Partial<Filters> }[] = [];
  for (const kind of dimensions) {
    const names = new Map(items[kind].map((item) => [keyFor(item), item.name]));
    for (const id of f[kind]) {
      const name = names.get(id) ?? "Missing record";
      const prefix =
        kind === "players" && f.match !== "Any" ? f.match + " · " : "";
      parts.push({
        label: prefix + name,
        clear: { [kind]: f[kind].filter((key) => key !== id) },
      });
    }
  }
  if (f.mode !== "Any") parts.push({ label: f.mode, clear: { mode: "Any" } });
  const range = (from: number | null, to: number | null) =>
    from === to
      ? String(from)
      : from && to
        ? `${from}–${to}`
        : from
          ? `${from}+`
          : `≤${to}`;
  if (f.minPlayers || f.maxPlayers)
    parts.push({
      label: range(f.minPlayers, f.maxPlayers) + " players",
      clear: { minPlayers: null, maxPlayers: null },
    });
  if (f.minMinutes || f.maxMinutes)
    parts.push({
      label: range(f.minMinutes, f.maxMinutes) + " min",
      clear: { minMinutes: null, maxMinutes: null },
    });
  if (f.period === "Custom")
    parts.push({
      label: dateText(f.start, prefs) + " – " + dateText(f.end, prefs),
      clear: { period: "All time", start: "", end: "" },
    });
  return parts;
}
