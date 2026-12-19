import type { Play, Player } from "./preview";
import { appearances, contest, groupBy, mission } from "./contests.ts";
import { keyFor, type Preferences } from "./workspace.ts";
import { people } from "./sessions.ts";

export const months = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];
export const days = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
];
export const weekday = (date: string) => new Date(date + "T00:00Z").getUTCDay();
export function shift(day: string, count: number, unit = "Day") {
  const date = new Date(day + "T00:00Z");
  if (unit === "Year") date.setUTCFullYear(date.getUTCFullYear() + count, 0, 1);
  else if (unit === "Month") date.setUTCMonth(date.getUTCMonth() + count, 1);
  else date.setUTCDate(date.getUTCDate() + count * (unit === "Week" ? 7 : 1));
  return date.toISOString().slice(0, 10);
}
export function periodStart(
  day: string,
  unit: string,
  week: Preferences["weekStart"],
) {
  if (unit === "Month") return day.slice(0, 7) + "-01";
  if (unit === "Year") return day.slice(0, 4) + "-01-01";
  if (unit === "Week")
    return shift(day, -((weekday(day) + (week === "Monday" ? 6 : 0)) % 7));
  return day;
}
export function calendarDays(
  day: string,
  unit: string,
  week: Preferences["weekStart"],
) {
  const start = periodStart(day, unit, week);
  // Count valid days without constructing a five-digit year in a date input.
  const length = unit === "Week" ? 7 : unit === "Month" ? 31 : 366;
  return Array.from({ length }, (_, i) => shift(start, i)).filter(
    (date) =>
      date.length === 10 &&
      !date.startsWith("+") &&
      !date.startsWith("-") &&
      (unit === "Week" ||
        date.slice(0, unit === "Year" ? 4 : 7) ===
          start.slice(0, unit === "Year" ? 4 : 7)),
  );
}
export function activityStreak(
  plays: Play[],
  today: string,
  unit: string,
  week: Preferences["weekStart"],
) {
  const start = (day: string) => periodStart(day, unit, week);
  const periods = groupBy(
    plays.filter((p) => !p.ignored && p.date <= today),
    (p) => start(p.date),
  );
  let last = "",
    best: string[] = [],
    run: string[] = [];
  for (const key of [...periods.keys()].sort()) {
    if (!last || shift(last, 1, unit) !== key) run = [];
    run.push(key);
    if (run.length >= best.length) best = run;
    last = key;
  }
  const info = (keys: string[]) => ({
    count: keys.length,
    first: keys[0],
    last: keys.at(-1),
    plays: keys.flatMap((k) => periods.get(k)!),
  });
  return {
    best: info(best),
    current: info(last >= shift(start(today), -1, unit) ? run : []),
  };
}

// Input is in chronological order. Ignore contests the player did not enter.
// Count shared wins once and report how many starts lack eligible outcomes.
export function winStreak(ordered: Play[], player: Player) {
  let run: Play[] = [],
    best: Play[] = [],
    skipped = 0;
  for (const p of ordered) {
    if (p.ignored || !p.players.some((a) => keyFor(a) === keyFor(player)))
      continue;
    const result = appearances([contest(p)]).find(
      (r) => keyFor(r.member.player) === keyFor(player),
    );
    if (!result || p.teams) {
      skipped++;
      continue;
    }
    if (!result.won) run = [];
    else {
      run.push(p);
      if (run.length >= best.length) best = run;
    }
  }
  return { current: run, best, skipped };
}

export function gamingGroups(plays: Play[], subset: string[] = []) {
  const groups = new Map<string, { members: Player[]; plays: Play[] }>();
  for (const play of plays) {
    if (play.ignored) continue;
    const known = people([play]);
    const members = subset.length
      ? known.filter((p) => subset.includes(keyFor(p)))
      : known;
    if (
      members.length < 2 ||
      (subset.length
        ? members.length !== subset.length
        : play.players.some((p) => p.anonymous))
    )
      continue;
    const id = members.map(keyFor).sort().join("|");
    if (!groups.has(id)) groups.set(id, { members, plays: [] });
    groups.get(id)!.plays.push(play);
  }
  return [...groups.values()].sort((a, b) => b.plays.length - a.plays.length);
}

export function memories(plays: Play[], date: string) {
  const past = plays.filter((p) => !p.ignored && p.date < date);
  const first = new Map<string, Play>();
  for (const p of past) {
    const key = keyFor(p.game);
    if (!first.has(key) || first.get(key)!.date > p.date) first.set(key, p);
  }
  const sameDay = (p: Play) => p.date.slice(5) === date.slice(5);
  return {
    anniversaries: [...first.values()].filter(sameDay),
    plays: past.filter(sameDay).sort((a, b) => b.date.localeCompare(a.date)),
  };
}
export function measure(rows: Play[], metric: string) {
  if (metric === "Minutes") return rows.reduce((sum, p) => sum + p.minutes, 0);
  if (metric === "Games") return new Set(rows.map((p) => keyFor(p.game))).size;
  return rows.length;
}

// The winners of one play. In team plays these are the members of the
// winning teams.
export function winnersOf(play: Play): Player[] {
  const c = contest(play);
  return c.sides.length
    ? c.sides
        .filter((s) => s.won)
        .flatMap((s) => s.members.map((m) => m.player))
    : play.winners;
}
// The result of one play in plain words, or nothing when it is unknown.
export function playResult(play: Play, me?: number) {
  const name = (p: { id: number; name: string }) =>
    p.id === me ? "You" : p.name;
  if (play.coop) {
    const won = mission(play);
    return won === true
      ? "Won together"
      : won === false
        ? "Lost together"
        : undefined;
  }
  const winners = winnersOf(play);
  if (!winners.length) return;
  const names = winners.map(name).join(", ");
  if (play.teams) return "Winning team: " + names;
  return (winners.length > 1 ? "Shared win: " : "Winner: ") + names;
}
// The calendar view that best shows a period. Named periods map by name, so
// "This month" stays a month on its first days. A custom range uses the
// smallest view that holds it.
export function calendarMode(
  period: string,
  bounds: { start: string; end: string },
) {
  if (/^\d{4}$/.test(period)) return "Year";
  const named: Record<string, string> = {
    "All time": "Lifetime",
    Today: "Week",
    "This week": "Week",
    "Last 7 days": "Week",
    "This month": "Month",
    "Last 30 days": "Month",
    "Previous month": "Month",
    "This quarter": "Year",
    "This year": "Year",
    "Last 90 days": "Year",
    "Last 365 days": "Year",
    "Previous year": "Year",
  };
  if (named[period]) return named[period];
  if (!bounds.start || !bounds.end) return "Lifetime";
  const days =
    Math.round((Date.parse(bounds.end) - Date.parse(bounds.start)) / 86400000) +
    1;
  return days <= 7
    ? "Week"
    : days <= 31
      ? "Month"
      : days <= 366
        ? "Year"
        : "Lifetime";
}
