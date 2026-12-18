import { contest, groupBy, numeric } from "./contests.ts";
import type { Play, SheetRow } from "./preview";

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
export function scoreGroups(plays: Play[]) {
  return groupBy(plays, (p) =>
    JSON.stringify([
      p.game.id,
      p.template,
      p.variant,
      p.scoring,
      p.coop,
      !!p.teams,
      p.players.length === 1,
      p.board,
    ]),
  );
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
          const label =
            (row.round ? "Rounds · " : "") + row.section + " / " + row.label;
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
