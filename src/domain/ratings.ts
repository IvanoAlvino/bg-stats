import { Rating, TrueSkill } from "ts-trueskill";
import { chronological, contest, groupBy } from "./contests.ts";
import type { Play, Player } from "./preview";

// Version 1, equal participation. Keep per-game and overall replays independent.
const skill = new TrueSkill(25, 25 / 3, 25 / 6, 25 / 300, 0.1);
type Estimate = { mu: number; sigma: number };
type Change = { play: Play; player: Player; before: Estimate; after: Estimate };
export function conservative(r: Estimate) {
  return r.mu - 3 * r.sigma;
}
export function replay(
  plays: Play[],
  gameId: number | undefined,
  timeZone: string,
) {
  const rows = chronological(
    plays.filter((p) => gameId === undefined || p.game.id === gameId),
    timeZone,
  );
  const history = new Map<number, Change[]>();
  const excluded = new Map<Play, string>();
  const rated: Play[] = [];
  let uncertain = false;
  let lastStamp: string | undefined;
  for (const { play, stamp, imprecise } of rows) {
    const { sides, reason } = contest(play);
    if (reason) {
      excluded.set(play, reason);
      continue;
    }
    const before = sides.map((s) =>
      s.members.map(
        (r) =>
          history.get(r.player.id)?.at(-1)?.after ?? { mu: 25, sigma: 25 / 3 },
      ),
    );
    let ratings: Rating[][];
    try {
      ratings = skill.rate(
        before.map((team) => team.map((r) => new Rating(r.mu, r.sigma))),
        sides.map((s) => s.rank!),
      );
      if (
        ratings
          .flat()
          .some(
            (r) =>
              !Number.isFinite(r.mu) ||
              !Number.isFinite(r.sigma) ||
              r.sigma <= 0,
          )
      )
        throw Error("Invalid rating");
    } catch {
      // Never apply a partial update if the model fails to converge.
      excluded.set(play, "Unstable rating update");
      continue;
    }
    if (imprecise || lastStamp === stamp) uncertain = true;
    lastStamp = stamp;
    rated.push(play);
    sides.forEach((s, i) =>
      s.members.forEach(({ player }, j) => {
        const { mu, sigma } = ratings[i][j];
        if (!history.has(player.id)) history.set(player.id, []);
        history
          .get(player.id)!
          .push({ player, play, before: before[i][j], after: { mu, sigma } });
      }),
    );
  }
  const board = [...history.values()]
    .map((changes) => {
      const last = changes.at(-1)!;
      return { ...last, score: conservative(last.after), changes };
    })
    .sort((a, b) => b.score - a.score || a.player.id - b.player.id);
  return {
    board,
    rated,
    uncertain,
    excluded: groupBy([...excluded.keys()], (p) => excluded.get(p)!),
  };
}
