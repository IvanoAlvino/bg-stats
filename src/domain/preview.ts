import { z } from "zod";

const entity = z.object({ id: z.int(), name: z.string().max(512) });
const result = z.object({ playerRefId: z.int(), winner: z.boolean() });
const source = z.object({
  userInfo: z.object({ meRefId: z.int().optional() }),
  players: z.array(
    entity.extend({
      isAnonymous: z.boolean().optional(),
      metaData: z.string().optional(),
    }),
  ),
  games: z.array(entity.extend({ cooperative: z.boolean().optional() })),
  plays: z.array(
    z.object({
      gameRefId: z.int(),
      playDate: z
        .string()
        .refine((v) => z.iso.date().safeParse(v.slice(0, 10)).success),
      playerScores: z.array(result),
      durationMin: z.int().nonnegative().optional(),
      ignored: z.boolean().optional(),
    }),
  ),
});

export type Game = { id: number; name: string; art?: number };
export type Player = { id: number; name: string };
export type Play = {
  game: Game;
  date: string;
  players: Player[];
  winners: Player[];
  minutes: number;
  coop: boolean;
  location?: string;
};
export type Library = { plays: Play[]; me?: Player; sample: boolean };

function index<T extends Player>(items: T[]) {
  const map = new Map(items.map((item) => [item.id, item]));
  if (map.size !== items.length)
    throw Error("Duplicate identifiers in backup.");
  return (id: number) => {
    const item = map.get(id);
    if (!item) throw Error("A play refers to a missing game or player.");
    return item;
  };
}

export function preview(text: string): Library {
  const raw = source.safeParse(JSON.parse(text));
  if (!raw.success) throw Error("Expected a complete BG Stats JSON export.");
  const data = raw.data;
  const game = index(data.games),
    player = index(data.players);
  const plays = data.plays
    .filter((p) => !p.ignored)
    .map((p) => {
      const title = game(p.gameRefId);
      return {
        game: title,
        date: p.playDate,
        minutes: p.durationMin ?? 0,
        coop: !!title.cooperative,
        players: p.playerScores.map((r) => player(r.playerRefId)),
        winners: p.playerScores
          .filter((r) => r.winner)
          .map((r) => player(r.playerRefId)),
      };
    });
  if (!plays.length) throw Error("This export has no active plays to preview.");
  return {
    plays: plays.sort((a, b) => b.date.localeCompare(a.date)),
    me: data.players.find((p) => p.id === data.userInfo.meRefId),
    sample: false,
  };
}

export function totals(plays: Play[]) {
  return {
    plays: plays.length,
    games: new Set(plays.map((p) => p.game.id)).size,
    minutes: plays.reduce((sum, p) => sum + p.minutes, 0),
    players: new Set(plays.flatMap((p) => p.players.map((r) => r.id))).size,
  };
}

export function byFrequency<T extends Player>(
  plays: Play[],
  pick: (p: Play) => T[],
) {
  const map = new Map<number, { item: T; count: number }>();
  for (const play of plays) {
    const unique = new Map(pick(play).map((item) => [item.id, item]));
    for (const item of unique.values()) {
      const row = map.get(item.id) ?? { item, count: 0 };
      row.count++;
      map.set(item.id, row);
    }
  }
  return [...map.values()].sort((a, b) => b.count - a.count);
}

export function series(plays: Play[], year: string) {
  const years = [...new Set(plays.map((p) => p.date.slice(0, 4)))].sort();
  const annual = year === "All time" && years.length > 1;
  const labels = annual
    ? years
    : [
        "Jan",
        "Feb",
        "Mar",
        "Apr",
        "May",
        "Jun",
        "Jul",
        "Aug",
        "Sep",
        "Oct",
        "Nov",
        "Dec",
      ];
  const groups = labels.map(() => [] as Play[]);
  const positions = new Map(years.map((y, i) => [y, i]));
  for (const p of plays)
    groups[
      annual
        ? positions.get(p.date.slice(0, 4))!
        : Number(p.date.slice(5, 7)) - 1
    ].push(p);
  return { labels, values: groups.map(totals) };
}
