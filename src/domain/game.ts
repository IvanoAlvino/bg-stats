import type { Game, Play, Player, Standing } from "./preview";
import {
  chronological,
  contest,
  cooperative,
  groupBy,
  mission,
  numeric,
} from "./contests.ts";
import { averageMinutes, scoreSummary, scoring } from "./scores.ts";
import { copyPlays, costs } from "./collection.ts";
import { gamesIn } from "./explorer.ts";

const mean = (values: number[]) =>
  values.length ? values.reduce((n, v) => n + v, 0) / values.length : undefined;

/**
 * The known result of each human in each play. A competitive play gives the
 * result of the side, so a team play counts for each teammate. A play
 * without sides (solo, or against an NPC) uses the recorded winner flags,
 * but only when the play has a winner. A play without a winner is unknown.
 */
export function outcomes(plays: Play[]) {
  return plays.flatMap((play) => {
    if (play.ignored || play.coop) return [];
    const { sides } = contest(play);
    if (sides.length)
      return sides.flatMap((side) =>
        side.members.map((m) => ({
          play,
          player: m.player,
          won: side.won,
          standing: m,
        })),
      );
    const rows = play.results ?? [];
    if (!rows.some((r) => r.winner)) return [];
    return rows
      .filter((r) => !r.npc && !r.player.anonymous)
      .map((r) => ({ play, player: r.player, won: !!r.winner, standing: r }));
  });
}

/**
 * Your rating of a game on the BGG scale from 1 to 10. The import holds it
 * as a whole number: 85 is 8.5.
 */
export function rating(game: Game) {
  const value = numeric(game.rating);
  return value ? value / 10 : undefined;
}

type Entry = {
  play: Play;
  /** No player: the row of the game itself in a cooperative game. */
  player?: Player;
  role?: string;
  won?: boolean;
  score?: number;
};
function figures(rows: Entry[], lowWins: boolean) {
  const known = rows.filter((r) => r.won !== undefined);
  const won = known.filter((r) => r.won);
  const lost = known.filter((r) => !r.won);
  const wins = won.length;
  const scores = rows.flatMap((r) => (r.score === undefined ? [] : [r.score]));
  // The row of the best score. With equal scores, the first row counts.
  const top = rows.reduce<Entry | undefined>(
    (best, r) =>
      r.score !== undefined &&
      (best === undefined ||
        (lowWins ? r.score < best.score! : r.score > best.score!))
        ? r
        : best,
    undefined,
  );
  return {
    plays: [...new Set(rows.map((r) => r.play))],
    wins,
    /** The plays of the wins. */
    won: [...new Set(won.map((r) => r.play))],
    losses: lost.length,
    /** The plays of the losses. */
    lost: [...new Set(lost.map((r) => r.play))],
    resolved: known.length,
    rate: known.length ? wins / known.length : undefined,
    average: mean(scores),
    best: top?.score,
    /** The play of the best score. */
    bestPlay: top?.play,
  };
}
/**
 * The results of one game for each player, for each role, and for each role
 * of each player. A win needs a known result (see `outcomes`). The best score
 * is the lowest score when low scores win.
 *
 * In a cooperative game the party wins or loses together: each player gets
 * the result of the party. The game is an opponent of its own (`opponent`):
 * it wins each play that the party loses.
 */
export function gameResults(plays: Play[], game: Game) {
  const own = plays.filter((p) => !p.ignored && p.game.id === game.id);
  const won = new Map<Standing, boolean>(
    outcomes(own).map((o) => [o.standing, o.won]),
  );
  const entries: Entry[] = own.flatMap((play) =>
    play.results?.length
      ? play.results
          .filter((r) => !r.npc && r.player && !r.player.anonymous)
          .map((r) => ({
            play,
            player: r.player,
            role: r.role ?? r.teamRole,
            won: play.coop ? mission(play) : won.get(r),
            score: game.noPoints ? undefined : numeric(r.score),
          }))
      : play.players
          .filter((player) => !player.anonymous)
          .map((player) => ({ play, player })),
  );
  const opponent = game.cooperative
    ? figures(
        own.map((play) => {
          const success = mission(play);
          return { play, won: success === undefined ? undefined : !success };
        }),
        false,
      )
    : undefined;
  const lowWins = game.highestWins === false;
  const byName = (a: string, b: string) =>
    a.localeCompare(b, "en", { numeric: true });
  const roles = (rows: Entry[]) =>
    [
      ...groupBy(
        rows.filter((r) => r.role),
        (r) => r.role!,
      ),
    ]
      .map(([role, group]) => ({ role, ...figures(group, lowWins) }))
      .sort(
        (a, b) => b.plays.length - a.plays.length || byName(a.role, b.role),
      );
  return {
    opponent,
    players: [...groupBy(entries, (r) => r.player!.id).values()]
      .map((group) => ({
        player: group[0].player!,
        ...figures(group, lowWins),
        roles: roles(group),
      }))
      .sort(
        (a, b) =>
          b.plays.length - a.plays.length ||
          byName(a.player.name, b.player.name),
      ),
    roles: roles(entries),
  };
}
export type GameResults = ReturnType<typeof gameResults>;

/**
 * Everything the game page shows about one game. `all` is the lifetime
 * history, `filtered` is the history in the global filters. Header figures
 * are lifetime, so they agree with the Library.
 */
export function gameProfile(
  game: Game,
  all: Play[],
  filtered: Play[],
  me: Player | undefined,
  timeZone: string,
) {
  const uses = (plays: Play[]) =>
    plays.filter((p) => !p.ignored && gamesIn(p).some((g) => g.id === game.id));
  const newest = (a: Play, b: Play) => b.date.localeCompare(a.date);
  const lifetime = uses(all).sort(newest),
    period = uses(filtered).sort(newest);
  // Plays of the game itself. A play with this game as an expansion counts
  // as a use, but its result and score belong to the base game.
  const own = lifetime.filter((p) => p.game.id === game.id);
  const ordered = chronological(own, timeZone).map((r) => r.play);

  const results = groupBy(outcomes(ordered), (r) => r.player.id);
  const record = (id: number) => {
    const rows = results.get(id) ?? [];
    const wins = rows.filter((r) => r.won).length;
    return {
      wins,
      resolved: rows.length,
      rate: rows.length ? wins / rows.length : undefined,
      rows,
    };
  };
  const mission = game.cooperative ? cooperative(ordered) : undefined;
  const decided = mission ? mission.wins + mission.losses : 0;
  const mine = me ? record(me.id) : undefined;
  // Runs of wins in my plays with a known result, oldest first.
  let current = 0,
    best = 0;
  for (const r of mine?.rows ?? []) {
    current = r.won ? current + 1 : 0;
    best = Math.max(best, current);
  }

  const scores = game.noPoints ? [] : scoring(own, new Map()).scores;

  // A pure expansion has no plays of its own. Its statistics are then the
  // plays of the base game that used it. With more than one base game, the
  // game most used with it counts: scores of different games do not compare.
  const host = own.length
    ? undefined
    : [...groupBy(lifetime, (p) => p.game.id).values()].sort(
        (a, b) =>
          b.length - a.length ||
          a[0].game.name.localeCompare(b[0].game.name, "en"),
      )[0]?.[0].game;
  const subject = host ? lifetime.filter((p) => p.game.id === host.id) : own;
  const counts = [...groupBy(subject, (p) => p.players.length)];
  const first = lifetime.at(-1),
    last = lifetime[0];
  const years: { year: string; plays: number }[] = [];
  if (first && last)
    for (
      let y = Number(first.date.slice(0, 4));
      y <= Number(last.date.slice(0, 4));
      y++
    )
      years.push({
        year: String(y),
        plays: lifetime.filter((p) => p.date.startsWith(String(y))).length,
      });

  return {
    lifetime,
    period,
    own,
    // The global filters hide a part of the lifetime history.
    narrowed: period.length !== lifetime.length,
    minutes: lifetime.reduce((n, p) => n + p.minutes, 0),
    first,
    last,
    years,
    mine: mine?.resolved ? mine : undefined,
    mission: mission && {
      ...mission,
      rate: decided ? mission.wins / decided : undefined,
      decided,
    },
    streak: mine?.resolved && !mission ? { current, best } : undefined,
    lastWin: mine?.rows.findLast((r) => r.won)?.play,
    scores: scoreSummary(scores),
    time: averageMinutes(own),
    longest: own.reduce<Play | undefined>(
      (best, p) => (p.minutes > (best?.minutes ?? 0) ? p : best),
      undefined,
    ),
    // The base game whose plays are the statistics of a pure expansion.
    host,
    // Plays for each number of players, smallest number first.
    counts: counts
      .map(([players, group]) => ({ players, plays: group.length }))
      .sort((a, b) => a.players - b.players),
    copies: (game.copies ?? []).map((copy, index) => ({
      copy,
      index: index + 1,
      ...costs(copy, copyPlays(game, copy, lifetime)),
    })),
    // Plays where this game was added to another game.
    asExpansion: lifetime.filter((p) => p.game.id !== game.id),
  };
}
export type GameProfile = ReturnType<typeof gameProfile>;
