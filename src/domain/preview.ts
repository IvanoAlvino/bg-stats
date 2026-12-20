import { z } from "zod";

const entity = z.object({ id: z.int(), name: z.string().max(512) });
const flag = z
  .union([z.boolean(), z.literal(1), z.literal(0)])
  .nullish()
  .transform(Boolean);
function npc(meta?: string | null) {
  try {
    const value = JSON.parse(meta ?? "{}")?.isNpc;
    return value === true || value === 1;
  } catch {
    return false;
  }
}
const result = z.object({
  playerRefId: z.int(),
  winner: flag,
  metaData: z.string().nullish(),
});
const source = z.object({
  userInfo: z.object({ meRefId: z.int().optional() }),
  players: z.array(
    entity.extend({
      isAnonymous: flag,
      metaData: z.string().optional(),
    }),
  ),
  locations: z.array(entity).default([]),
  games: z.array(entity.extend({ cooperative: flag })),
  plays: z.array(
    z.object({
      locationRefId: z.int().nullish(),
      usesTeams: flag,
      gameRefId: z.int(),
      playDate: z
        .string()
        .refine((v) => z.iso.date().safeParse(v.slice(0, 10)).success),
      playerScores: z.array(result),
      durationMin: z.int().nonnegative().optional(),
      ignored: flag,
    }),
  ),
});

export type Copy = {
  uuid: string;
  edition?: string;
  year?: string;
  status: string[];
  languages?: string;
  publishers?: string;
  acquired?: string;
  price?: string;
  currency?: string;
  versionId?: string;
};
export type Game = Player & {
  art?: number;
  year?: string;
  designers?: string;
  rating?: string;
  designerNames?: string[];
  minPlayers?: number;
  maxPlayers?: number;
  minMinutes?: number;
  maxMinutes?: number;
  playerRange?: string;
  timeRange?: string;
  age?: string;
  expansion?: boolean;
  base?: boolean;
  cooperative?: boolean;
  highestWins?: boolean;
  noPoints?: boolean;
  teams?: boolean;
  bggId?: number;
  image?: string;
  thumb?: string;
  copies?: Copy[];
};
export type Standing = {
  player: Player;
  position: number;
  npc: boolean;
  score?: string;
  rank?: number;
  winner?: boolean;
  role?: string;
  team?: string;
  teamRole?: string;
  seat?: number;
  starting?: boolean;
  first?: boolean;
};
export type SheetRow = {
  category?: string;
  round?: boolean;
  section: string;
  label: string;
  cells: { position: number | null; key?: string; value: string | null }[];
};
export type PlayExtras = {
  notes?: string;
  variant?: string;
  rows?: SheetRow[];
  photoCount?: number;
};
export type Player = {
  anonymous?: boolean;
  /** Version of the uploaded picture. Absent if the player has none. */
  avatar?: string;
  id: number;
  uuid?: string;
  name: string;
};
export type Play = {
  uuid?: string;
  copyUuid?: string;
  ignored?: boolean;
  board?: string;
  expansions?: Game[];
  results?: Standing[];
  hasNotes?: boolean;
  extras?: PlayExtras;
  game: Game;
  date: string;
  players: Player[];
  winners: Player[];
  minutes: number;
  coop: boolean;
  place?: Player;
  teams?: boolean;
  originalDate?: string;
  manualWinner?: boolean;
  scoring?: string;
  variant?: string;
  template?: string;
  sheetVersion?: string;
  scoreType?: string;
};
export type Library = {
  exportedAt?: string | null;
  ignored?: Play[];
  games?: Game[];
  players?: Player[];
  locations?: Player[];
  plays: Play[];
  me?: Player;
  sample: boolean;
};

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
  const locations = new Map(data.locations.map((l) => [l.id, l]));
  const people = data.players.map((p) => ({ ...p, anonymous: p.isAnonymous }));
  const game = index(data.games),
    player = index(people);
  const plays = data.plays
    .filter((p) => !p.ignored)
    .map((p) => {
      const title = game(p.gameRefId);
      return {
        game: title,
        place:
          p.locationRefId == null ? undefined : locations.get(p.locationRefId),
        teams: p.usesTeams,
        date: p.playDate,
        minutes: p.durationMin ?? 0,
        coop: !!title.cooperative,
        players: p.playerScores
          .filter(
            (r) => !npc(r.metaData) && !npc(player(r.playerRefId).metaData),
          )
          .map((r) => player(r.playerRefId)),
        winners: p.playerScores
          .filter((r) => r.winner)
          .map((r) => player(r.playerRefId)),
      };
    });
  if (!plays.length) throw Error("This export has no active plays to preview.");
  return {
    plays: plays.sort((a, b) => b.date.localeCompare(a.date)),
    me: people.find((p) => p.id === data.userInfo.meRefId),
    games: data.games,
    players: people.filter((p) => !npc(p.metaData)),
    locations: data.locations,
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

// Keep short periods readable and include empty days/months within a selection.
export function series(plays: Play[], bounds?: { start: string; end: string }) {
  const months = [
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
  if (!plays.length) return { labels: [], values: [], groups: [] as Play[][] };
  const days = plays.map((p) => p.date.slice(0, 10)).sort();
  const start = bounds?.start || days[0]?.slice(0, 4) + "-01-01";
  const end = bounds?.end || days.at(-1)?.slice(0, 4) + "-12-31";

  const daily = Date.parse(end) - Date.parse(start) < 31 * 86400000;
  const span =
    (Number(end.slice(0, 4)) - Number(start.slice(0, 4))) * 12 +
    Number(end.slice(5, 7)) -
    Number(start.slice(5, 7));
  const annual = span >= 18;
  const length = daily ? 10 : annual ? 4 : 7;
  const groups = new Map<string, Play[]>();
  if (!annual) {
    const cursor = new Date(start + "T00:00Z");
    if (!daily) cursor.setUTCDate(1);
    while (cursor.toISOString().slice(0, 10) <= end) {
      groups.set(cursor.toISOString().slice(0, length), []);
      if (daily) cursor.setUTCDate(cursor.getUTCDate() + 1);
      else cursor.setUTCMonth(cursor.getUTCMonth() + 1);
      if (cursor.getUTCFullYear() > 9999) break;
    }
  }
  for (const p of plays) {
    const key = p.date.slice(0, length);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(p);
  }
  const keys = [...groups.keys()].sort();
  const labels = keys.map((key) => {
    if (annual) return key;
    const [year, month, day] = key.split("-");
    const label = months[Number(month) - 1];
    if (daily) return Number(day) + " " + label;
    return start.slice(0, 4) === end.slice(0, 4)
      ? label
      : label + " " + year.slice(-2);
  });
  const buckets = keys.map((key) => groups.get(key)!);
  return { labels, values: buckets.map(totals), groups: buckets };
}
