import { z } from "zod";
import type { Library, Play, Player } from "./preview";

export const periods = [
  "All time",
  "Today",
  "Last 7 days",
  "Last 30 days",
  "Last 90 days",
  "Last 365 days",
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
export const appThemes = ["dark", "light", "ember", "lagoon", "sand"] as const;
export type AppTheme = (typeof appThemes)[number];
/** Themes with dark text on a light page. They share the light style rules. */
export const isLight = (theme: AppTheme) =>
  theme === "light" || theme === "sand";
export const preferencesSchema = z.strictObject({
  theme: z.enum(appThemes),
  collapsed: z.boolean(),
  covers: z.boolean(),
  dateFormat: z.enum(dateFormats),
  clock: z.enum(["12h", "24h"]),
  weekStart: z.enum(["Monday", "Sunday"]),
  timeZone: z.string().refine((v) => timeZones.has(v)),
  currency: z.string().refine((v) => currencies.has(v)),
  numberFormat: z.enum(numberFormats),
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
const months = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];
// "2025-03-08" → "8 Mar 2025". Every date of the app uses this form.
export function dateText(day: string, _p?: Preferences) {
  const [y, m, d] = day.slice(0, 10).split("-");
  return `${Number(d)} ${months[Number(m) - 1]} ${y}`;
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
export type Found = {
  kind: Dimension;
  item: Player;
  /** The number of plays. An expansion counts once for each play. */
  plays: number;
  /** The day of the newest play. */
  last?: string;
};
/**
 * The results of the search dialog, with the facts that answer most
 * questions. Without a query: the games and players of the newest plays.
 * `plays` must be in order of date, newest first.
 */
export function lookup(
  items: Catalog,
  plays: Play[],
  query: string,
  me?: Player,
  limit = 12,
): Found[] {
  const facts = new Map<string, { plays: number; last: string }>();
  const recent = new Map<string, { kind: Dimension; item: Player }>();
  for (const p of plays) {
    const seen = new Set<string>();
    const count = (kind: Dimension, item: Player) => {
      const key = kind + "/" + keyFor(item);
      if (seen.has(key)) return;
      seen.add(key);
      const fact = facts.get(key);
      if (fact) fact.plays++;
      else {
        facts.set(key, { plays: 1, last: p.date });
        const self = kind === "players" && item.id === me?.id;
        if (kind !== "locations" && !self)
          recent.set(key, { kind, item });
      }
    };
    count("games", p.game);
    for (const g of p.expansions ?? []) count("games", g);
    for (const player of p.players)
      if (!player.anonymous) count("players", player);
    if (p.place) count("locations", p.place);
  }
  const found =
    !normalizeSearch(query) && recent.size
      ? [...recent.values()].slice(0, limit)
      : search(items, query);
  return found.map(({ kind, item }) => ({
    kind,
    item,
    plays: 0,
    ...facts.get(kind + "/" + keyFor(item)),
  }));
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
