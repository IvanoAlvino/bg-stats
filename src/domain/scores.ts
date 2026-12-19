import { contest, groupBy, numeric } from "./contests.ts";
import type { Play, Player, SheetRow } from "./preview";

export function distribution(values: number[]) {
  if (!values.length) return;
  const sorted = [...values].sort((a, b) => a - b),
    n = values.length;
  const mean = values.reduce((s, n) => s + n, 0) / n;
  const q = (p: number) => {
    const i = (n - 1) * p,
      lo = Math.floor(i);
    return sorted[lo] + (sorted[Math.ceil(i)] - sorted[lo]) * (i - lo);
  };
  return {
    n,
    mean,
    min: sorted[0],
    max: sorted[n - 1],
    q1: q(0.25),
    median: q(0.5),
    q3: q(0.75),
    sd:
      n > 1
        ? Math.sqrt(values.reduce((s, v) => s + (v - mean) ** 2, 0) / (n - 1))
        : undefined,
  };
}
export function scoring(plays: Play[], sheets: Map<string, SheetRow[]>) {
  const observations = plays.flatMap((play) => {
    const { sides } = contest(play);
    const winners = new Set(
      sides
        .filter((s) => s.won)
        .flatMap((s) => s.members.map((m) => m.position)),
    );
    return (play.results ?? [])
      .filter((r) => !r.npc)
      .map((r) => ({
        play,
        position: r.position,
        player: r.player,
        value: numeric(r.score),
        won: winners.has(r.position),
        // Known result of this participant. A play without a resolved
        // contest (co-op, solo, with an NPC) uses the recorded winner flag.
        outcome: sides.length ? winners.has(r.position) : r.winner,
      }));
  });
  const byPlay = groupBy(observations, (o) => o.play);
  const cells = plays.flatMap((p) => {
    const participants = new Map(byPlay.get(p)?.map((o) => [o.position, o]));
    return (sheets.get(p.uuid!) ?? p.extras?.rows ?? []).flatMap(
      (row, index) => {
        if (/^(?:sub[\s-]*)?total(?:s)?$/i.test(row.label.trim())) return [];
        return row.cells.flatMap((cell) => {
          const o =
            cell.position === null
              ? undefined
              : participants.get(cell.position);
          const value = numeric(cell.value);
          if (!o || value === undefined) return [];
          // "Group 1" is the default name of a group without a name. It says
          // nothing, so only a named group or a round shows before the row.
          const named = row.round || !/^Group \d+$/.test(row.section);
          const label =
            (row.round ? "Rounds · " : "") +
            (named ? row.section + " / " : "") +
            row.label;
          return [
            {
              ...o,
              value,
              label,
              key: JSON.stringify([row.category ?? index, label]),
            },
          ];
        });
      },
    );
  });
  const scores = observations.flatMap((o) =>
    o.value === undefined ? [] : [{ ...o, value: o.value }],
  );
  const margins = plays.flatMap((play) => {
    const value = contest(play).margin;
    return value === undefined ? [] : [{ value, play }];
  });
  return {
    scores,
    total: observations.length,
    margins,
    categories: groupBy(cells, (c) => c.key),
  };
}

export type Score = {
  play: Play;
  player: Player;
  value: number;
  outcome?: boolean;
};
// The six figures of a score summary. Winning and losing figures count only
// scores with a known result. A shared win counts as a win.
export function scoreSummary(scores: Score[]) {
  const extreme = (rows: Score[], sign: 1 | -1) =>
    rows.reduce<Score | undefined>(
      (best, row) =>
        !best || (row.value - best.value) * sign > 0 ? row : best,
      undefined,
    );
  const mean = (rows: Score[]) =>
    rows.length
      ? rows.reduce((n, r) => n + r.value, 0) / rows.length
      : undefined;
  const won = scores.filter((s) => s.outcome === true),
    lost = scores.filter((s) => s.outcome === false);
  return {
    count: scores.length,
    top: extreme(scores, 1),
    highestLosing: extreme(lost, 1),
    averageWinning: mean(won),
    average: mean(scores),
    lowestWinning: extreme(won, -1),
    lowest: extreme(scores, -1),
  };
}
// Only plays with a recorded duration count.
export function averageMinutes(plays: Play[]) {
  const timed = plays.filter((p) => p.minutes > 0);
  return {
    timed: timed.length,
    mean: timed.length
      ? timed.reduce((n, p) => n + p.minutes, 0) / timed.length
      : undefined,
  };
}
// One row for each number of human players, smallest first.
export function byPlayerCount(plays: Play[], scores: Score[]) {
  const values = groupBy(scores, (s) => s.play);
  return [...groupBy(plays, (p) => p.players.length)]
    .sort(([a], [b]) => a - b)
    .map(([players, group]) => {
      const summary = scoreSummary(group.flatMap((p) => values.get(p) ?? []));
      return {
        players,
        plays: group,
        time: averageMinutes(group),
        average: summary.average,
        averageWinning: summary.averageWinning,
      };
    });
}
