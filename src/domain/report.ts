import type { Play, Game, Player } from "./preview";
import type { Options, Section } from "./report-options";
import {
  dateBounds,
  emptyFilters,
  keyFor,
  matchesPlay,
  type Preferences,
} from "./workspace.ts";
import { avatarUrl } from "./avatar.ts";
import { comparisonBounds, type Bounds } from "./analytics.ts";
import { groupBy, contest } from "./contests.ts";
import { gamingGroups } from "./activity.ts";

export type Cell = string | number;
export type Table = {
  title: Section;
  columns: string[];
  rows: Cell[][];
  /** The picture of each row, for the screen only. Files do not use it. */
  pics?: (string | undefined)[];
};
type Source = {
  all: Play[];
  games: Game[];
  options: Options;
  today: string;
  cutoff?: string;
  weekStart: Preferences["weekStart"];
  /** Settings › Show BGG cover images. */
  covers: boolean;
};
/** The first and the last year with plays, up to today. */
export function playYears(all: Play[], today: string) {
  const days = all
    .filter((p) => !p.ignored && p.date <= today)
    .map((p) => p.date);
  const now = today.slice(0, 4);
  if (!days.length) return { first: now, last: now };
  return {
    first: days.reduce((a, b) => (a < b ? a : b)).slice(0, 4),
    last: days.reduce((a, b) => (a > b ? a : b)).slice(0, 4),
  };
}
/** The year that a report shows: the chosen year or the last year with plays. */
export function reportYear(options: Options, all: Play[], today: string) {
  return options.year || playYears(all, today).last;
}
export function clean(text: string) {
  return text
    .replace(/[\ud800-\udfff]/gu, "�")
    .replace(/[\x00-\x1f\x7f-\x9f\u202a-\u202e\u2066-\u2069\ufffe\uffff]/g, " ")
    .trim();
}
const range = (b: Bounds) => (b.start ? b.start + " – " + b.end : "All time");
function totals(plays: Play[]) {
  return {
    plays: plays.length,
    games: new Set(plays.map((p) => keyFor(p.game))).size,
    days: new Set(plays.map((p) => p.date)).size,
    minutes: plays.reduce((sum, p) => sum + p.minutes, 0),
    timed: plays.filter((p) => p.minutes > 0).length,
    players: new Set(
      plays.flatMap((p) => p.players.filter((a) => !a.anonymous).map(keyFor)),
    ).size,
  };
}
function aliases(prefix: string, show: boolean) {
  // Aliases count the players in the order of their first play.
  const order = new Map<string, number>();
  return (v: Player) => {
    const k = keyFor(v);
    if (!order.has(k)) order.set(k, order.size + 1);
    return show && !v.anonymous ? clean(v.name) : prefix + " " + order.get(k);
  };
}
// A year compares with the same days of the year before. All time has no
// comparison.
function lastSeason(bounds: Bounds, period: string) {
  if (!bounds.start || bounds.end < bounds.start || !/^\d{4}$/.test(period))
    return;
  return comparisonBounds(bounds, period, "Last year");
}

// This projection is the privacy boundary for every renderer. Keep source
// objects, notes and media out of the public result. A `pic` is the address
// of a picture for the screen; pages embed the picture data, never the
// address.
export function makeReport(source: Source) {
  const { options, today, all, games } = source;
  const isYear = options.format === "Wrapped" || options.span === "Year";
  const filters = emptyFilters(
    isYear ? reportYear(options, all, today) : "All time",
  );
  const requested = dateBounds(filters, today, source.weekStart);
  const last = all.reduce(
    (end, p) => (!p.ignored && p.date > end && p.date <= today ? p.date : end),
    "",
  );
  const coverage =
    source.cutoff && source.cutoff < today
      ? last > source.cutoff
        ? last
        : source.cutoff
      : today;
  const bounds = { ...requested };
  if (isYear && coverage < bounds.end) bounds.end = coverage;
  const partial = isYear && bounds.end < requested.end;
  const match = (b: Bounds) =>
    all.filter((p) => !p.ignored && matchesPlay(p, filters, b));
  const plays = match(bounds).sort(
    (a, b) =>
      a.date.localeCompare(b.date) ||
      (a.uuid ?? "").localeCompare(b.uuid ?? ""),
  );
  const previous = lastSeason(bounds, filters.period);
  const stats = totals(plays);
  const baseline = previous ? totals(match(previous)) : undefined;
  const title = (g: Game) => clean(g.name),
    person = aliases("Player", !options.shareSafe);
  const cover = (g: Game) => (source.covers ? g.thumb : undefined);
  const face = (p: Player) =>
    !options.shareSafe && !p.anonymous && p.uuid && p.avatar
      ? avatarUrl(p.uuid, p.avatar)
      : undefined;
  const gameRows = groupBy(plays, (p) => keyFor(p.game));
  const rank = [...gameRows.values()]
    .sort(
      (a, b) =>
        b.length - a.length ||
        keyFor(a[0].game).localeCompare(keyFor(b[0].game)),
    )
    .map((list) => ({
      name: title(list[0].game),
      pic: cover(list[0].game),
      ...totals(list),
    }));
  const months = [...groupBy(plays, (p) => p.date.slice(0, 7))].map(
    ([month, rows]) => {
      const best = [...groupBy(rows, (p) => keyFor(p.game)).values()].sort(
        (a, b) => b.length - a.length,
      )[0];
      return {
        month,
        ...totals(rows),
        top: title(best[0].game),
        times: best.length,
      };
    },
  );
  const metrics = [
    ["Plays", "plays"],
    ["Primary games", "games"],
    ["Active days", "days"],
    ["Minutes", "minutes"],
    ["Timed plays", "timed"],
    ["Identified players", "players"],
  ] as const;
  const tables: Table[] = [];
  const add = (
    title: Section,
    columns: string[],
    rows: Cell[][],
    pics?: (string | undefined)[],
  ) => tables.push({ title, columns, rows, ...(pics ? { pics } : {}) });
  add(
    "Summary",
    ["Metric", range(bounds), ...(previous ? [range(previous), "Change"] : [])],
    metrics.map(([label, key]) => [
      label,
      stats[key],
      ...(baseline ? [baseline[key], stats[key] - baseline[key]] : []),
    ]),
  );
  add(
    "Monthly",
    ["Month", "Plays", "Games", "Minutes", "Most played"],
    months.map((m) => [m.month, m.plays, m.games, m.minutes, m.top]),
  );
  add(
    "Games",
    ["Game", "Plays", "Days", "Minutes", "Timed"],
    rank.map((g) => [g.name, g.plays, g.days, g.minutes, g.timed]),
    rank.map((g) => g.pic),
  );
  const participants = new Map<
    string,
    {
      name: string;
      pic?: string;
      plays: Play[];
      wins: number;
      eligible: number;
    }
  >();
  for (const p of plays) {
    const sides = p.teams ? [] : contest(p).sides;
    for (const player of p.players) {
      const key = keyFor(player);
      if (!participants.has(key))
        participants.set(key, {
          name: person(player),
          pic: face(player),
          plays: [],
          wins: 0,
          eligible: 0,
        });
      const row = participants.get(key)!;
      row.plays.push(p);
      const side = sides.find((s) =>
        s.members.some((r) => keyFor(r.player) === key),
      );
      if (side) {
        row.eligible++;
        if (side.won) row.wins++;
      }
    }
  }
  const players = [...participants.values()]
    .sort((a, b) => b.plays.length - a.plays.length)
    .map((p) => ({
      name: p.name,
      pic: p.pic,
      plays: p.plays.length,
      games: new Set(p.plays.map((a) => keyFor(a.game))).size,
      wins: p.wins,
      eligible: p.eligible,
    }));
  add(
    "Players",
    ["Player", "Plays", "Games", "Wins", "Eligible"],
    players.map((p) => [p.name, p.plays, p.games, p.wins, p.eligible]),
    players.map((p) => p.pic),
  );
  const groups = gamingGroups(plays).map((g) => ({
    name: g.members.map(person).join(" + "),
    pics: g.members.map(face),
    ...totals(g.plays),
  }));
  add(
    "Groups",
    ["Lineup", "Plays", "Days", "Games", "Minutes"],
    groups.map((g) => [g.name, g.plays, g.days, g.games, g.minutes]),
  );
  const uses = new Map<string, number>();
  for (const p of plays) {
    for (const key of new Set([p.game, ...(p.expansions ?? [])].map(keyFor)))
      uses.set(key, (uses.get(key) ?? 0) + 1);
  }
  const collection = games
    .filter((g) => g.copies?.some((c) => c.status.includes("Owned")))
    .map((g) => ({
      name: title(g),
      pic: cover(g),
      copies: g.copies!.filter((c) => c.status.includes("Owned")).length,
      uses: uses.get(keyFor(g)) ?? 0,
    }))
    .sort((a, b) => b.uses - a.uses);
  add(
    "Collection",
    ["Owned game", "Copies", "Uses"],
    collection.map((g) => [g.name, g.copies, g.uses]),
    collection.map((g) => g.pic),
  );
  add(
    "Play log",
    [
      "Date",
      "Game",
      "Players",
      "Minutes",
      ...(options.shareSafe ? [] : ["Location"]),
    ],
    plays.map((p) => [
      p.date,
      title(p.game),
      p.players.map(person).join(", "),
      p.minutes || "",
      ...(options.shareSafe ? [] : [p.place ? clean(p.place.name) : ""]),
    ]),
  );
  const period = range(bounds);
  return {
    period,
    partial,
    year: isYear ? filters.period : undefined,
    previous: previous ? range(previous) : undefined,
    stats,
    baseline,
    rank,
    months,
    players,
    groups,
    collection,
    tables,
  };
}
export type Report = ReturnType<typeof makeReport>;
