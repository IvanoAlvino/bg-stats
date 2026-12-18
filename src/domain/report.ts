import type { Play, Game, Player } from "./preview";
import type { Options, Privacy, Section } from "./templates";
import { annual } from "./templates.ts";
import {
  dateBounds,
  keyFor,
  matchesPlay,
  type Filters,
  type Preferences,
} from "./workspace.ts";
import { comparisonBounds, type Bounds } from "./analytics.ts";
import { groupBy, contest } from "./contests.ts";
import { gamingGroups } from "./activity.ts";

export type Cell = string | number;
export type Table = { title: Section; columns: string[]; rows: Cell[][] };
type Source = {
  all: Play[];
  games: Game[];
  filters: Filters;
  options: Options;
  privacy: Privacy;
  today: string;
  cutoff?: string;
  weekStart: Preferences["weekStart"];
};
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
  const order = new Map<string, number>();
  return (v: Player) => {
    const k = keyFor(v);
    if (!order.has(k)) order.set(k, order.size + 1);
    return show && !v.anonymous ? clean(v.name) : prefix + " " + order.get(k);
  };
}
function lastSeason(
  bounds: Bounds,
  partial: boolean,
  period: string,
  comparison: Options["comparison"],
) {
  if (!bounds.start || bounds.end < bounds.start || comparison === "Off")
    return;
  if (partial && /^\d{4}$/.test(period))
    return comparisonBounds(bounds, period, "Last year");
  return comparisonBounds(bounds, period, comparison);
}

// This projection is the privacy boundary for every renderer. Keep source
// objects, UUIDs, notes and media out of the public result.
export function makeReport(source: Source) {
  const { filters, options, privacy, today, all, games } = source;
  const requested = dateBounds(filters, today, source.weekStart);
  const isYear = annual(options.format);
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
  const previous = lastSeason(
    bounds,
    partial,
    filters.period,
    options.comparison,
  );
  const stats = totals(plays);
  const baseline = previous ? totals(match(previous)) : undefined;
  const title = aliases("Game", !privacy.hideGames),
    person = aliases("Player", privacy.names);
  const gameRows = groupBy(plays, (p) => keyFor(p.game));
  const rank = [...gameRows.values()]
    .sort(
      (a, b) =>
        b.length - a.length ||
        keyFor(a[0].game).localeCompare(keyFor(b[0].game)),
    )
    .map((list) => ({ name: title(list[0].game), ...totals(list) }));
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
  const add = (title: Section, columns: string[], rows: Cell[][]) => {
    if (options.sections.includes(title)) tables.push({ title, columns, rows });
  };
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
  );
  const participants = new Map<
    string,
    { name: string; plays: Play[]; wins: number; eligible: number }
  >();
  for (const p of plays) {
    const sides = p.teams ? [] : contest(p).sides;
    for (const player of p.players) {
      const key = keyFor(player);
      if (!participants.has(key))
        participants.set(key, {
          name: person(player),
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
      plays: p.plays.length,
      games: new Set(p.plays.map((a) => keyFor(a.game))).size,
      wins: p.wins,
      eligible: p.eligible,
    }));
  add(
    "Players",
    ["Player", "Plays", "Games", "Wins", "Eligible"],
    players.map((p) => [p.name, p.plays, p.games, p.wins, p.eligible]),
  );
  const groups = gamingGroups(plays).map((g) => ({
    name: g.members.map(person).join(" + "),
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
    .filter(
      (g) =>
        (!filters.games.length || filters.games.includes(keyFor(g))) &&
        g.copies?.some((c) => c.status.includes("Owned")),
    )
    .map((g) => ({
      name: title(g),
      copies: g.copies!.filter((c) => c.status.includes("Owned")).length,
      uses: uses.get(keyFor(g)) ?? 0,
    }))
    .sort((a, b) => b.uses - a.uses);
  add(
    "Collection",
    ["Owned game", "Copies", "Uses"],
    collection.map((g) => [g.name, g.copies, g.uses]),
  );
  add(
    "Play log",
    [
      "Date",
      "Game",
      "Players",
      "Minutes",
      ...(privacy.locations ? ["Location"] : []),
    ],
    plays.map((p) => [
      p.date,
      title(p.game),
      p.players.map(person).join(", "),
      p.minutes || "",
      ...(privacy.locations ? [p.place ? clean(p.place.name) : ""] : []),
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
