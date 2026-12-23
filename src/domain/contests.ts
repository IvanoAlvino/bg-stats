import type { Play, Player, Standing } from "./preview";

export function numeric(value?: string | null) {
  const s = value?.trim();
  return s && /^[+-]?\d{1,20}(?:\.\d{1,8})?$/.test(s) ? Number(s) : undefined;
}

export function groupBy<T, K>(rows: T[], key: (r: T) => K) {
  const groups = new Map<K, T[]>();
  for (const row of rows) {
    const k = key(row);
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k)!.push(row);
  }
  return groups;
}

// Local wall times stay local. Convert offset-bearing timestamps before
// interleaving them with local records, preserving sub-second precision.
export function chronological(plays: Play[], timeZone: string) {
  const format = new Intl.DateTimeFormat("sv-SE", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    fractionalSecondDigits: 3,
    hourCycle: "h23",
  });
  const rows = plays
    .filter((p) => !p.ignored)
    .map((play) => {
      let raw = play.originalDate ?? play.date;
      let zoned = /(?:Z|[+-]\d\d:\d\d)$/.test(raw);
      let date = new Date(raw.replace(" ", "T") + (zoned ? "" : "Z"));
      // A time that does not parse: keep the day.
      if (isNaN(date.getTime())) {
        raw = raw.slice(0, 10);
        zoned = false;
        date = new Date(raw + "T00:00Z");
      }
      const stamp = zoned
        ? format.format(date).replace(",", ".")
        : date.toISOString().slice(0, -1).replace("T", " ");
      return { play, stamp, imprecise: !/[T ]\d\d:\d\d:\d\d/.test(raw) };
    });
  return rows.sort(
    (a, b) =>
      a.stamp.localeCompare(b.stamp, "en") ||
      (a.play.uuid ?? "").localeCompare(b.play.uuid ?? "", "en"),
  );
}

type Side = { members: Standing[]; won: boolean; rank?: number };
export type Contest = {
  play: Play;
  sides: Side[];
  reason?: string;
  margin?: number;
};
export function contest(play: Play): Contest {
  const skip = (reason: string) => ({ play, reason, sides: [] });
  if (play.ignored) return skip("Ignored");
  if (play.coop) return skip("Cooperative");
  const rows = play.results ?? [];
  if (!rows.length || rows.some((r) => !r.player))
    return skip("Missing standings");
  if (rows.some((r) => r.npc || r.player.anonymous))
    return skip("NPC or anonymous player");
  if (rows.length === 1) return skip("Solo");
  if (new Set(rows.map((r) => r.player.id)).size !== rows.length)
    return skip("Repeated participant");
  if (rows.some((r) => !!r.team !== !!play.teams))
    return skip("Unverified teams");
  const groups = [...groupBy(rows, (r) => r.team ?? r.player.id).values()];
  if (groups.length < 2) return skip("Only one team");
  if (
    groups.some((g) =>
      g.some((r) => r.rank !== g[0].rank || r.winner !== g[0].winner),
    )
  )
    return skip("Conflicting team results");
  const sides = groups.map((members) => ({
    members,
    won: !!members[0].winner,
    rank: members[0].rank,
  }));
  const complete = sides.every((s) => s.rank !== undefined && s.rank > 0);
  const flags =
    sides.every((s) => s.members[0].winner !== undefined) &&
    sides.some((s) => s.won);
  const conflicts = () =>
    sides.some(
      (s) =>
        s.rank !== undefined &&
        s.members[0].winner !== undefined &&
        (s.rank === 1) !== s.won,
    );
  if (
    sides.some(
      (s) =>
        s.rank !== undefined &&
        (!Number.isInteger(s.rank) || s.rank < 1 || s.rank > sides.length),
    )
  )
    return skip("Invalid rank");
  if (conflicts() || (complete && !sides.some((s) => s.rank === 1)))
    return skip("Conflicting ranks and winners");
  const scores = groups.map((g) => numeric(g[0].score));
  const comparable =
    play.game.highestWins !== undefined &&
    !play.game.noPoints &&
    scores.every(
      (v, i) =>
        v !== undefined && groups[i].every((r) => numeric(r.score) === v),
    );
  const ordered = comparable
    ? scores.map((n) => n! * (play.game.highestWins ? 1 : -1))
    : [];
  const sorted = [...ordered].sort((a, b) => b - a);
  const scoreRanks = ordered.map((n) => sorted.indexOf(n) + 1);
  const consistent =
    comparable &&
    sides.every(
      (s, i) =>
        (s.rank === undefined || s.rank === scoreRanks[i]) &&
        (s.members[0].winner === undefined || s.won === (scoreRanks[i] === 1)),
    );
  if (!complete) {
    if (!play.manualWinner && consistent) {
      sides.forEach((s, i) => (s.rank = scoreRanks[i]));
    } else if (flags) {
      // Winner-only results imply a full ordering only when at most one side lost.
      if (sides.filter((s) => !s.won).length > 1)
        return { play, sides, reason: "Winners only" };
      sides.forEach((s) => (s.rank = s.won ? 1 : sides.length));
    } else return skip("Incomplete outcome");
  }
  for (const s of sides) s.won = s.rank === 1;
  return {
    play,
    sides,
    margin: consistent ? sorted[0] - sorted[1] : undefined,
  };
}

export function appearances(contests: Contest[]) {
  return contests.flatMap(({ play, sides }) => {
    const k = sides.filter((s) => s.won).length;
    return sides.flatMap((side) =>
      side.members.map((member) => ({
        play,
        member,
        won: side.won,
        shared: side.won && k > 1,
        adjusted: (side.won ? 1 / k : 0) - 1 / sides.length,
        units: sides.length,
      })),
    );
  });
}
export type Appearance = ReturnType<typeof appearances>[number];
export function summary(rows: Appearance[]) {
  const wins = rows.filter((r) => r.won).length;
  return {
    wins,
    shared: rows.filter((r) => r.shared).length,
    rate: rows.length ? wins / rows.length : undefined,
    adjusted: rows.reduce((n, r) => n + r.adjusted, 0),
  };
}
export function comparison(contests: Contest[], a: Player, b: Player) {
  const meetings: Play[] = [];
  let ahead = 0,
    ties = 0;
  for (const { play, sides, reason } of contests) {
    if (reason) continue;
    const side = (p: Player) =>
      sides.find((s) => s.members.some((r) => r.player.id === p.id));
    const x = side(a),
      y = side(b);
    if (!x || !y || x === y) continue;
    meetings.push(play);
    if (x.rank! < y.rank!) ahead++;
    if (x.rank === y.rank) ties++;
  }
  return {
    ahead,
    ties,
    behind: meetings.length - ahead - ties,
    meetings,
    rate: meetings.length ? (ahead + ties / 2) / meetings.length : undefined,
  };
}

// The result of the party in a cooperative play. All humans won and no NPC
// won: a success. No human won (each flag is an explicit "no"): a loss, with
// or without an NPC opponent. Missing or mixed flags: unknown.
export function mission(play: Play) {
  const humans = play.results?.filter((r) => !r.npc) ?? [];
  const opponents = play.results?.filter((r) => r.npc) ?? [];
  if (!humans.length) return;
  if (
    humans.every((r) => r.winner === true) &&
    !opponents.some((r) => r.winner)
  )
    return true;
  if (humans.every((r) => r.winner === false)) return false;
}
export function cooperative(plays: Play[]) {
  let wins = 0,
    losses = 0,
    streak = 0,
    best = 0;
  for (const p of plays) {
    const result = mission(p);
    if (result) {
      wins++;
      best = Math.max(best, ++streak);
    } else {
      streak = 0;
      if (result === false) losses++;
    }
  }
  return { wins, losses, streak, best, unknown: plays.length - wins - losses };
}

// Individual competitive appearances: resolved contests without teams. This
// is the population behind every win-rate table, matrix and the dashboard.
export function individual(contests: Contest[]) {
  return appearances(contests.filter((c) => c.sides.length && !c.play.teams));
}
export type Tally = ReturnType<typeof summary> & {
  resolved: number;
  plays: Play[];
};
export function tally(rows: Appearance[]): Tally {
  return {
    ...summary(rows),
    resolved: rows.length,
    plays: [...new Set(rows.map((r) => r.play))],
  };
}
// Groups appearances by a row key and optionally a column key. Each row has a
// total over all its columns, so an "All games" column needs no second pass.
export function winRates<R, C = never>(
  rows: Appearance[],
  row: (a: Appearance) => R,
  column?: (a: Appearance) => C,
) {
  const result = new Map<R, { total: Tally; cells: Map<C, Tally> }>();
  for (const [key, group] of groupBy(rows, row))
    result.set(key, {
      total: tally(group),
      cells: column
        ? new Map([...groupBy(group, column)].map(([c, g]) => [c, tally(g)]))
        : new Map(),
    });
  return result;
}
