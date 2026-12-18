import { z } from "zod";
import {
  dimensions,
  emptyFilters,
  filtersSchema,
  keyFor,
  matchesPlay,
} from "./workspace.ts";
import type { Play, Game } from "./preview";
import { shiftDay } from "./analytics.ts";

export const goalKinds = [
  "Dynamic grid",
  "Fixed grid",
  "Plays",
  "Distinct games",
  "Active days",
  "Minutes",
] as const;
export const repeats = ["Once", "Monthly", "Yearly"] as const;
export function isGrid(kind: string) {
  return kind === "Fixed grid" || kind === "Dynamic grid";
}
const date = z.iso.date().refine((day) => day >= "0001-01-01");
export const goalSchema = z
  .strictObject({
    version: z.literal(1),
    id: z.guid(),
    name: z
      .string()
      .trim()
      .min(1, "Name your challenge.")
      .max(80)
      .regex(/^[^\x00-\x1f]+$/),
    kind: z.enum(goalKinds),
    amount: z.int().min(1).max(1000000),
    perGame: z.int().min(1).max(100),
    repeat: z.enum(repeats),
    start: date,
    end: date.nullable(),
    filters: filtersSchema.refine(
      (f) => f.period === "All time" && !f.start && !f.end,
    ),
  })
  .refine(
    (g) => (g.repeat === "Once" ? !!g.end && g.end >= g.start : g.end === null),
    "Choose an end on or after the start.",
  )
  .refine(
    (g) => !isGrid(g.kind) || g.amount <= 100,
    "A grid can have up to 100 games.",
  )
  .refine(
    (g) => g.kind !== "Fixed grid" || g.filters.games.length === g.amount,
    "Select exactly one title per grid row.",
  )
  .refine(
    (g) =>
      g.kind !== "Dynamic grid" ||
      !g.filters.games.length ||
      g.filters.games.length >= g.amount,
    "Select enough eligible titles or clear the game filter.",
  );

export const goalList = z
  .array(goalSchema)
  .max(60)
  .refine((list) => new Set(list.map((g) => g.id)).size === list.length);
export const storedGoals = goalList.refine((list) =>
  list.every((g) =>
    dimensions.every((k) =>
      g.filters[k].every((id) => !id.startsWith("local:")),
    ),
  ),
);
export type Goal = z.infer<typeof goalSchema>;
export type GoalState = { revision: number; definitions: Goal[] };
export const emptyGoals = (): GoalState => ({ revision: 0, definitions: [] });
export function template(id: string, today: string): Goal {
  return {
    version: 1,
    id,
    name: "",
    kind: "Dynamic grid",
    amount: 10,
    perGame: 10,
    start: today.slice(0, 4) + "-01-01",
    end: null,
    repeat: "Yearly",
    filters: emptyFilters(),
  };
}
export function sampleGoals(): GoalState {
  const grid = template("00000000-0000-4000-8000-000000000001", "2024-01-01");
  return {
    revision: 0,
    definitions: [
      { ...grid, name: "The 10 × 10 challenge" },
      {
        ...grid,
        id: "00000000-0000-4000-8000-000000000002",
        name: "Monthly game nights",
        kind: "Active days",
        repeat: "Monthly",
        amount: 12,
      },
    ],
  };
}
export function periodFor(g: Goal, on: string) {
  if (g.repeat === "Once") return { start: g.start, end: g.end! };
  const anchor = on < g.start ? g.start : on;
  const yearly = g.repeat === "Yearly";
  const first = yearly
    ? anchor.slice(0, 4) + "-01-01"
    : anchor.slice(0, 7) + "-01";
  const date = new Date(first + "T00:00Z");
  date.setUTCMonth(date.getUTCMonth() + (yearly ? 12 : 1), 0);
  return {
    start: first < g.start ? g.start : first,
    end: date.toISOString().slice(0, 10),
  };
}
export function eligible(g: Goal, play: Play) {
  // Game conditions refer to primary titles. Expansion use never adds a second credit.
  return (
    !play.ignored &&
    (!g.filters.games.length || g.filters.games.includes(keyFor(play.game))) &&
    matchesPlay(play, g.filters, { start: g.start, end: g.end ?? "" })
  );
}
export function orderedPlays(plays: Play[]) {
  return plays
    .filter((p) => !p.ignored)
    .sort(
      (a, b) =>
        a.date.localeCompare(b.date) ||
        (a.uuid ?? "").localeCompare(b.uuid ?? ""),
    );
}
function pace(
  start: string,
  end: string,
  today: string,
  count: number,
  target: number,
) {
  const days = (a: string, b: string) =>
    (Date.parse(b) - Date.parse(a)) / 86400000;
  const total = days(start, end) + 1;
  const elapsed = Math.max(0, Math.min(total, days(start, today) + 1));
  const expected = (target * elapsed) / total;
  const remaining = Math.max(0, target - count);
  const active = today >= start && today <= end && remaining > 0;
  const weekly = active
    ? (remaining * 7) / Math.max(1, total - elapsed)
    : undefined;
  const estimate =
    active && count ? Math.ceil((elapsed * target) / count) - 1 : undefined;
  const forecast =
    estimate !== undefined && estimate <= days(start, "9999-12-31")
      ? shiftDay(start, estimate)
      : undefined;
  const status = !remaining
    ? "Complete"
    : today < start
      ? "Upcoming"
      : today > end
        ? "Ended"
        : count >= expected
          ? "On pace"
          : "Behind pace";
  return { status, remaining, expected, weekly, forecast };
}

export type GridRow = { key: string; game?: Game; plays: Play[] };
// Pass plays in local day order. Only the current winners of a dynamic grid
// supply its evidence. Excess plays cannot displace another capped title.
export function progress(
  g: Goal,
  ordered: Play[],
  games: Game[],
  today: string,
  on = today,
) {
  const period = periodFor(g, on);
  const rows = ordered.filter(
    (p) =>
      p.date >= period.start &&
      p.date <= period.end &&
      p.date <= today &&
      eligible(g, p),
  );
  const grid = isGrid(g.kind);
  const target = grid ? g.amount * g.perGame : g.amount;
  let cells: GridRow[] = [],
    evidence: Play[] = [];
  if (grid) {
    const grouped = new Map<string, GridRow>();
    if (g.kind === "Fixed grid") {
      const lookup = new Map(games.map((game) => [keyFor(game), game]));
      for (const key of g.filters.games)
        grouped.set(key, { key, game: lookup.get(key), plays: [] });
    }
    for (const p of rows) {
      const key = keyFor(p.game);
      if (!grouped.has(key)) grouped.set(key, { key, game: p.game, plays: [] });
      const cell = grouped.get(key)!;
      if (cell.plays.length < g.perGame) cell.plays.push(p);
    }
    cells = [...grouped.values()];
    if (g.kind === "Dynamic grid")
      cells.sort(
        (a, b) =>
          b.plays.length - a.plays.length || a.key.localeCompare(b.key, "en"),
      );
    cells = cells.slice(0, g.amount);
    evidence = cells.flatMap((c) => c.plays);
  } else {
    const used = new Set<string>();
    for (const p of rows) {
      const key =
        g.kind === "Distinct games"
          ? keyFor(p.game)
          : g.kind === "Active days"
            ? p.date
            : p.uuid!;
      if ((g.kind === "Minutes" && !p.minutes) || used.has(key)) continue;
      used.add(key);
      evidence.push(p);
    }
  }
  const count =
    g.kind === "Minutes"
      ? evidence.reduce((n, p) => n + p.minutes, 0)
      : evidence.length;
  return {
    goal: g,
    ...period,
    grid,
    cells,
    target,
    count,
    evidence,
    percent: Math.min(100, Math.floor((count * 100) / target)),
    ...pace(period.start, period.end, today, count, target),
  };
}
export type Progress = ReturnType<typeof progress>;
export function pastPeriods(
  g: Goal,
  ordered: Play[],
  games: Game[],
  today: string,
) {
  if (g.repeat === "Once") return [];
  const current = periodFor(g, today);
  const groups = new Map<string, Play[]>();
  for (const p of ordered) {
    if (p.date < g.start || p.date >= current.start || !eligible(g, p))
      continue;
    const key = periodFor(g, p.date).start;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(p);
  }
  return [...groups].reverse().map(([start, plays]) => {
    const { end, count, target } = progress(g, plays, games, today, start);
    return { start, end, count, target };
  });
}
export function gridSuggestions(goals: Progress[]) {
  const suggestions = new Map<string, string>();
  for (const g of goals) {
    if (!g.grid || g.weekly === undefined) continue;
    for (const cell of g.cells)
      if (
        cell.game &&
        cell.plays.length < g.goal.perGame &&
        !suggestions.has(cell.key)
      )
        suggestions.set(cell.key, g.goal.name);
  }
  return suggestions;
}
