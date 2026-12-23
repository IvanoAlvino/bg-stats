import type { Game, Play, Player } from "./preview";
import { hCore } from "./analytics.ts";
import { contest, groupBy, individual, summary } from "./contests.ts";
import { days, months, periodStart, shift, weekday } from "./activity.ts";
import { dateText, keyFor, type Preferences } from "./workspace.ts";

// The Overview tab of Insights has its own period and its own games filter.
// It does not use the Period and the Filters of the header.
export const spans = ["Month", "Year", "All", "Custom"] as const;
export type Span = (typeof spans)[number];
export type Selection = {
  span: Span;
  /** A day in the month or the year that shows. */
  anchor?: string;
  /** The dates of a custom period. */
  start?: string;
  end?: string;
  /** Keys of the selected games. Empty: all games. */
  games: string[];
  chart?: string;
  table?: string;
};
export type Unit = "Day" | "Month" | "Year";
type Bounds = { start: string; end: string };

const short = (day: string) => months[Number(day.slice(5, 7)) - 1].slice(0, 3);

/** The first and the last day of the selection. All time has no limits. */
export function overviewBounds(s: Selection, today: string): Bounds {
  const anchor = s.anchor ?? today;
  if (s.span === "Month") {
    const start = periodStart(anchor, "Month", "Monday");
    return { start, end: shift(shift(start, 1, "Month"), -1) };
  }
  if (s.span === "Year") {
    const year = anchor.slice(0, 4);
    return { start: year + "-01-01", end: year + "-12-31" };
  }
  if (s.span === "Custom") return { start: s.start ?? "", end: s.end ?? "" };
  return { start: "", end: "" };
}

/** The anchor one or more months or years away. */
export function stepAnchor(anchor: string, span: Span, count: number) {
  const unit = span === "Year" ? "Year" : "Month";
  return shift(periodStart(anchor, unit, "Monday"), count, unit);
}

/** "Dec 2026" for a month, "2026" for a year. */
export function anchorLabel(anchor: string, span: Span) {
  const year = anchor.slice(0, 4);
  return span === "Year" ? year : short(anchor) + " " + year;
}

// A month shows days, a year shows months and all time shows years. A custom
// period follows the same rule by its length.
export function bucketUnit(span: Span, bounds: Bounds): Unit {
  if (span === "Month") return "Day";
  if (span === "Year") return "Month";
  if (span === "All" || !bounds.start || !bounds.end) return "Year";
  const length =
    Math.round((Date.parse(bounds.end) - Date.parse(bounds.start)) / 86400000) +
    1;
  return length <= 31 ? "Day" : length <= 366 ? "Month" : "Year";
}

export type Bucket = {
  key: string;
  /** Short text for the axis. */
  label: string;
  /** Full text, for a tooltip or a list title. */
  title: string;
  plays: Play[];
  minutes: number;
};
// One bucket for each day, month or year of the period, also without plays.
// A period without limits goes from the first play to the last play.
export function buckets(plays: Play[], bounds: Bounds, unit: Unit): Bucket[] {
  const dates = plays.map((p) => p.date.slice(0, 10)).sort();
  const start = bounds.start || dates[0];
  const end = bounds.end || dates.at(-1);
  if (!start || !end || start > end) return [];
  const groups = groupBy(plays, (p) =>
    periodStart(p.date.slice(0, 10), unit, "Monday"),
  );
  const oneYear = start.slice(0, 4) === end.slice(0, 4);
  const oneMonth = start.slice(0, 7) === end.slice(0, 7);
  const list: Bucket[] = [];
  for (
    let key = periodStart(start, unit, "Monday");
    key <= end;
    key = shift(key, 1, unit)
  ) {
    const rows = groups.get(key) ?? [];
    const year = key.slice(0, 4);
    const day = String(Number(key.slice(8)));
    list.push({
      key,
      label:
        unit === "Year"
          ? year
          : unit === "Month"
            ? short(key) + (oneYear ? "" : " " + year)
            : day + (oneMonth ? "" : " " + short(key)),
      title:
        unit === "Year"
          ? year
          : unit === "Month"
            ? short(key) + " " + year
            : dateText(key),
      plays: rows,
      minutes: rows.reduce((sum, p) => sum + p.minutes, 0),
    });
  }
  return list;
}

export type Share = {
  label: string;
  plays: Play[];
  /** "other": the small groups together. "none": plays without a value. */
  kind?: "other" | "none";
};
/** The plays of each day of the week, from the first day of the week. */
export function weekdayShares(
  plays: Play[],
  weekStart: Preferences["weekStart"],
): Share[] {
  const groups = groupBy(plays, (p) => weekday(p.date.slice(0, 10)));
  const first = weekStart === "Monday" ? 1 : 0;
  return days.map((_, i) => {
    const index = (i + first) % 7;
    return { label: days[index], plays: groups.get(index) ?? [] };
  });
}
// The locations with the most plays. The remaining locations go together
// into "Other". Plays without a location are a group of their own.
export function locationShares(plays: Play[], top = 7): Share[] {
  const known = plays.filter((p) => p.place);
  const ranked = [...groupBy(known, (p) => keyFor(p.place!)).values()].sort(
    (a, b) =>
      b.length - a.length ||
      a[0].place!.name.localeCompare(b[0].place!.name, "en"),
  );
  const shares: Share[] = ranked
    .slice(0, top)
    .map((rows) => ({ label: rows[0].place!.name, plays: rows }));
  const rest = ranked.slice(top).flat();
  if (rest.length) shares.push({ label: "Other", plays: rest, kind: "other" });
  const none = plays.filter((p) => !p.place);
  if (none.length)
    shares.push({ label: "No location", plays: none, kind: "none" });
  return shares;
}

const named = (p: Play) => p.players.filter((v) => !v.anonymous);
const distinct = (items: Player[]) => new Set(items.map(keyFor)).size;
const minutesOf = (rows: Play[]) => rows.reduce((sum, p) => sum + p.minutes, 0);

type Top = { name: string; count: number };
// The record with the most plays. Equal counts: the first name wins.
function top(groups: Map<string, { item: Player; count: number }>) {
  let best: Top | undefined;
  for (const { item, count } of groups.values())
    if (
      !best ||
      count > best.count ||
      (count === best.count && item.name.localeCompare(best.name, "en") < 0)
    )
      best = { name: item.name, count };
  return best;
}
function tally(plays: Play[], get: (p: Play) => Player[], skip?: Player) {
  const groups = new Map<string, { item: Player; count: number }>();
  for (const play of plays)
    for (const item of new Map(get(play).map((v) => [keyFor(v), v])).values()) {
      const key = keyFor(item);
      if (skip && key === keyFor(skip)) continue;
      if (!groups.has(key)) groups.set(key, { item, count: 0 });
      groups.get(key)!.count++;
    }
  return groups;
}

// The six figures on top of the Overview tab, with the data for their
// captions. `me` is the owner of the library: the most frequent player is
// the most frequent other player.
export function overviewStats(plays: Play[], me?: Player) {
  const places = tally(plays, (p) => (p.place ? [p.place] : []));
  const people = tally(plays, named);
  const core = hCore(plays);
  const timed = plays.filter((p) => p.minutes > 0);
  return {
    plays: plays.length,
    locations: places.size,
    players: people.size,
    hIndex: core.size,
    minutes: minutesOf(plays),
    days: new Set(plays.map((p) => p.date.slice(0, 10))).size,
    /** The plays with a recorded duration. */
    timed,
    /** The plays of the games that make the H-index. */
    core: plays.filter((p) => core.has(p.game.id)),
    topLocation: top(places),
    topPlayer: top(tally(plays, named, me)),
  };
}

export type GameRow = {
  game: Game;
  plays: Play[];
  minutes: number;
  locations: number;
  players: number;
};
/** One row for each primary game, most played first. */
export function gameRows(plays: Play[]): GameRow[] {
  return [...groupBy(plays, (p) => p.game.id).values()]
    .map((rows) => ({
      game: rows[0].game,
      plays: rows,
      minutes: minutesOf(rows),
      locations: distinct(rows.flatMap((p) => (p.place ? [p.place] : []))),
      players: distinct(rows.flatMap(named)),
    }))
    .sort(
      (a, b) =>
        b.plays.length - a.plays.length ||
        a.game.name.localeCompare(b.game.name, "en"),
    );
}

export type PlayerRow = {
  player: Player;
  plays: Play[];
  games: number;
  minutes: number;
  /** Wins in resolved competitive plays. No such play: no value. */
  wins?: number;
  rate?: number;
};
// One row for each named player, most plays first. Wins and the win rate use
// the resolved individual competitive plays only, as on the player page.
export function playerRows(plays: Play[]): PlayerRow[] {
  const results = groupBy(individual(plays.map(contest)), (r) =>
    keyFor(r.member.player),
  );
  const groups = new Map<string, { player: Player; plays: Play[] }>();
  for (const play of plays)
    for (const player of new Map(
      named(play).map((p) => [keyFor(p), p]),
    ).values()) {
      const key = keyFor(player);
      if (!groups.has(key)) groups.set(key, { player, plays: [] });
      groups.get(key)!.plays.push(play);
    }
  return [...groups]
    .map(([key, { player, plays: rows }]) => {
      const resolved = results.get(key);
      const s = resolved ? summary(resolved) : undefined;
      return {
        player,
        plays: rows,
        games: new Set(rows.map((p) => p.game.id)).size,
        minutes: minutesOf(rows),
        wins: s?.wins,
        rate: s?.rate,
      };
    })
    .sort(
      (a, b) =>
        b.plays.length - a.plays.length ||
        a.player.name.localeCompare(b.player.name, "en"),
    );
}
