import { contest } from "./contests.ts";
import type { Game, Player, Play } from "./preview";
import type { Metric, Compare } from "./layout";
import type { Filters } from "./workspace";

export type Bounds = { start: string; end: string };
export function shiftDay(day: string, days: number) {
  const value = new Date(day + "T00:00Z");
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
}
function shiftMonth(day: string, months: number) {
  const date = new Date(day + "T00:00Z");
  const original = date.getUTCDate();
  date.setUTCDate(1);
  date.setUTCMonth(date.getUTCMonth() + months + 1, 0);
  date.setUTCDate(Math.min(original, date.getUTCDate()));
  return date.toISOString().slice(0, 10);
}
export function comparisonBounds(
  { start, end }: Bounds,
  period: string,
  comparison: Compare,
): Bounds | undefined {
  if (!start || !end || comparison === "Off") return;
  if (comparison === "Last year")
    return { start: shiftMonth(start, -12), end: shiftMonth(end, -12) };
  if (period === "Previous month")
    return { start: shiftMonth(start, -1), end: shiftDay(start, -1) };
  if (period === "Previous year" || /^\d{4}$/.test(period))
    return { start: shiftMonth(start, -12), end: shiftDay(start, -1) };
  const days = 1 + (Date.parse(end) - Date.parse(start)) / 86400000;
  return { start: shiftDay(start, -days), end: shiftDay(start, -1) };
}
export function partialPeriod(
  period: Filters["period"],
  bounds: Bounds,
  today: string,
) {
  if (bounds.end !== today) return false;
  const next = shiftDay(today, 1);
  if (period === "This week") return bounds.start !== shiftDay(today, -6);
  if (period === "This month") return !next.endsWith("-01");
  if (period === "This quarter") return !/-(01|04|07|10)-01$/.test(next);
  return period === "This year" && !next.endsWith("-01-01");
}

export function hIndex(plays: Play[]) {
  return hCore(plays).size;
}
// The games that make the H-index: the h games with h or more plays each.
export function hCore(plays: Play[]) {
  const counts = new Map<number, number>();
  for (const p of plays)
    counts.set(p.game.id, (counts.get(p.game.id) ?? 0) + 1);
  const ranked = [...counts].sort((a, b) => b[1] - a[1]);
  return new Set(ranked.filter(([, n], i) => n >= i + 1).map(([id]) => id));
}

export function firstPlays(all: Play[], person?: Player) {
  const first = new Map<number, Play>();
  if (person)
    for (const p of all) {
      if (p.ignored || !p.players.some((r) => r.id === person.id)) continue;
      const old = first.get(p.game.id);
      if (
        !old ||
        p.date < old.date ||
        (p.date === old.date &&
          (p.originalDate ?? "") < (old.originalDate ?? ""))
      )
        first.set(p.game.id, p);
    }
  return new Set(first.values());
}
export type Measure = { value: number | null; rows: Play[]; note: string };
// Plain words instead of "2/3": "2 wins out of 3 games".
export function winsText(wins: number, games: number) {
  return (
    wins +
    (wins === 1 ? " win" : " wins") +
    " out of " +
    games +
    (games === 1 ? " game" : " games")
  );
}
export function measures(
  rows: Play[],
  person: Player | undefined,
  first: Set<Play>,
): Record<Metric, Measure> {
  const known = rows.filter((p) => p.minutes > 0);
  const minutes = known.reduce((sum, p) => sum + p.minutes, 0);
  const expansions = rows.filter((p) => p.expansions?.length);
  const uses = expansions.reduce((n, p) => n + p.expansions!.length, 0);
  const count = (plays: Play[], get: (p: Play) => Player[]) =>
    new Set(plays.flatMap((p) => get(p).map((v) => v.id))).size;
  const named = (p: Play) => p.players.filter((v) => !v.anonymous);
  const personal = person
    ? rows.filter((p) => p.players.some((v) => v.id === person.id))
    : [];
  const newGames = rows.filter((p) => first.has(p));
  const competitive = personal.filter(
    (p) =>
      p.players.length >= 2 &&
      !p.coop &&
      !p.teams &&
      !p.results?.some((r) => r.team),
  );
  const resolved: Play[] = [],
    wins: Play[] = [],
    tied: Play[] = [];
  for (const p of competitive) {
    const winners = p.results
      ? contest(p)
          .sides.filter((s) => s.won)
          .flatMap((s) => s.members.map((m) => m.player))
      : p.winners;
    if (!winners.length) continue;
    resolved.push(p);
    if (winners.some((w) => w.id === person?.id)) {
      wins.push(p);
      if (winners.length > 1) tied.push(p);
    }
  }
  const metric = (value: number | null, rows: Play[], note: string) => ({
    value,
    rows,
    note,
  });
  const unavailable = metric(null, [], "No personal profile");
  const days = new Set(rows.map((p) => p.date)).size;
  const core = hCore(rows);
  const plural = (n: number, s: string) => n + " " + s + (n === 1 ? "" : "s");
  const coverage =
    "Duration recorded for " +
    known.length +
    " of " +
    plural(rows.length, "play");
  return {
    plays: metric(
      rows.length,
      rows,
      "On " + days + (days === 1 ? " day" : " different days"),
    ),
    days: metric(days, rows, plural(rows.length, "play") + " in total"),
    games: metric(
      count(rows, (p) => [p.game]),
      rows,
      (count(rows, (p) => [p.game]) === 1 ? "One game" : "Different games") +
        " in " +
        plural(rows.length, "play"),
    ),
    expansions: metric(
      uses,
      expansions,
      plural(expansions.length, "play") + " with expansions",
    ),
    minutes: metric(known.length ? minutes : null, known, coverage),
    mean: metric(known.length ? minutes / known.length : null, known, coverage),
    players: metric(
      count(rows, named),
      rows.filter((p) => named(p).length),
      "Named players, without anonymous players",
    ),
    first: person
      ? metric(newGames.length, newGames, "Played for the first time")
      : unavailable,
    hIndex: metric(
      core.size,
      rows.filter((p) => core.has(p.game.id)),
      core.size +
        (core.size === 1 ? " game" : " games") +
        " with " +
        core.size +
        " or more plays each",
    ),
    winRate: person
      ? metric(
          resolved.length ? (wins.length / resolved.length) * 100 : null,
          wins,
          winsText(wins.length, resolved.length) +
            " · " +
            plural(tied.length, "shared win"),
        )
      : unavailable,
  };
}

export function utilization(
  games: Game[],
  plays: Play[],
  ids: string[],
  keyFor: (g: Game) => string,
) {
  const owned = games.filter(
    (g) =>
      (!ids.length || ids.includes(keyFor(g))) &&
      g.copies?.some((c) => c.status.includes("Owned")),
  );
  const pool = new Set(owned.map((g) => g.id));
  const used = new Set<number>();
  const rows = plays.filter((p) => {
    const matches = [p.game, ...(p.expansions ?? [])].filter((g) =>
      pool.has(g.id),
    );
    for (const game of matches) used.add(game.id);
    return !!matches.length;
  });
  return { owned, used, rows };
}
