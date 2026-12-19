import { coverUrl } from "./catalog.ts";
import type { Normalized } from "./import";
import type {
  Copy,
  Game,
  Library,
  Play,
  Player,
  PlayExtras,
  SheetRow,
  Standing,
} from "./preview";

type Fields = Record<string, unknown>;
function object(v: unknown): Fields {
  return v && typeof v === "object" && !Array.isArray(v) ? (v as Fields) : {};
}
function label(v: unknown): string | undefined {
  if (typeof v === "number") return String(v);
  if (typeof v === "string") return v.trim() || undefined;
  if (Array.isArray(v))
    return (
      v
        .map((item) => label(object(item).name ?? item))
        .filter(Boolean)
        .join(", ") || undefined
    );
  return undefined;
}
function positive(v: unknown) {
  const n = Number(label(v));
  return n > 0 && Number.isFinite(n) ? String(n) : undefined;
}
function range(from: unknown, to: unknown) {
  const a = positive(from),
    b = positive(to);
  return a && b
    ? a === b
      ? a
      : a + "–" + b
    : a
      ? a + "+"
      : b
        ? "≤" + b
        : undefined;
}

type SourceCopy = {
  uuid: string;
  gameId: number;
  owned?: boolean;
  wishlist?: boolean;
  price?: unknown;
  currency?: string | null;
  acquiredOn?: Date | string | null;
  data: unknown;
};
function edition(c: SourceCopy): Copy {
  const d = object(c.data),
    m = object(d.metadata);
  const status: string[] = [];
  if (c.owned) status.push("Owned");
  if (c.wishlist) status.push("Wishlist");
  for (const [key, name] of Object.entries({
    statusPrevOwned: "Previously owned",
    statusWantToPlay: "Want to play",
    statusForTrade: "For trade",
    statusPreordered: "Preordered",
    statusWantInTrade: "Want in trade",
    statusWantToBuy: "Want to buy",
  })) {
    if (d[key] === true || d[key] === 1) status.push(name);
  }
  return {
    uuid: c.uuid,
    edition: label(d.versionName) ?? label(d.gameName),
    year: positive(d.year),
    versionId: positive(d.bggVersionId),
    status,
    languages: label(m.VersionLanguages),
    publishers: label(m.VersionPublishers),
    price: c.price == null ? undefined : String(c.price),
    currency: c.currency ?? undefined,
    acquired: c.acquiredOn
      ? new Date(c.acquiredOn).toISOString().slice(0, 10)
      : undefined,
  };
}

function group<T, K>(rows: T[], key: (r: T) => K) {
  const groups = new Map<K, T[]>();
  for (const row of rows) {
    const id = key(row);
    if (!groups.has(id)) groups.set(id, []);
    groups.get(id)!.push(row);
  }
  return groups;
}
type RecordGame = Player & {
  data: unknown;
  cooperative?: boolean | null;
  highestWins?: boolean | null;
  noPoints?: boolean | null;
  expansion?: boolean | null;
  baseGame?: boolean | null;
  bggId?: number | null;
};
type RecordPlay = {
  data?: unknown;
  uuid: string;
  gameId: number;
  playedAt: string;
  ignored?: boolean;
  copyUuid?: string | null;
  locationId?: number | null;
  minutes?: number | null;
  board?: string | null;
  teams?: boolean | null;
  comments?: string | null;
};
type Source = {
  games: RecordGame[];
  players: (Player & { npc: boolean })[];
  locations: Player[];
  meId: number | null;
  copies: SourceCopy[];
  plays: RecordPlay[];
  sheets?: { playUuid: string; template: unknown }[];
  results: Pick<
    Normalized["results"][number],
    | "playUuid"
    | "position"
    | "playerId"
    | "rawScore"
    | "winner"
    | "role"
    | "rank"
    | "team"
    | "teamRole"
    | "starting"
    | "seat"
    | "newPlayer"
    | "npc"
  >[];
  expansions: Normalized["expansions"];
};
const identity = ({ id, name, uuid, anonymous }: Player) => ({
  id,
  name,
  uuid,
  anonymous,
});

function enabled(v: unknown) {
  return v === 1 || v === true;
}
function fingerprint(...fields: unknown[]) {
  return JSON.stringify(fields.map(label));
}
// Build the same public projection for a local backup and a database snapshot.
// Never spread private metadata, imported URLs or device paths into this view.
export function explore(
  source: Source,
  extras?: Map<string, PlayExtras>,
): Library {
  const copies = group(
    [...source.copies].sort((a, b) => a.uuid.localeCompare(b.uuid, "en")),
    (c) => c.gameId,
  );
  const games = new Map<number, Game>();
  for (const g of source.games) {
    const d = object(g.data);
    games.set(g.id, {
      ...identity(g),
      year: positive(d.bggYear),
      bggId: g.bggId ?? undefined,
      image: coverUrl(d.urlImage),
      thumb: coverUrl(d.urlThumb) ?? coverUrl(d.urlImage),
      designers: label(d.designers),
      designerNames: Array.isArray(d.designers)
        ? d.designers.flatMap((v) => label(object(v).name ?? v) ?? [])
        : label(d.designers)
            ?.split(/\s*[;,]\s*/)
            .filter(Boolean),
      minPlayers: Number(positive(d.minPlayerCount)) || undefined,
      maxPlayers: Number(positive(d.maxPlayerCount)) || undefined,
      minMinutes: Number(positive(d.minPlayTime)) || undefined,
      maxMinutes: Number(positive(d.maxPlayTime)) || undefined,
      rating: positive(d.rating),
      playerRange: range(d.minPlayerCount, d.maxPlayerCount),
      timeRange: range(d.minPlayTime, d.maxPlayTime),
      age: positive(d.minAge),
      cooperative: g.cooperative ?? undefined,
      highestWins: g.highestWins ?? undefined,
      noPoints: g.noPoints ?? undefined,
      teams: enabled(d.usesTeams),
      expansion: !!g.expansion,
      base: !!g.baseGame,
      copies: copies.get(g.id)?.map(edition) ?? [],
    });
  }
  const people = new Map(source.players.map((p) => [p.id, identity(p)]));
  const peopleByDefault = new Set(
    source.players.filter((p) => !p.npc).map((p) => p.id),
  );
  const humans = new Set(peopleByDefault);
  const places = new Map(source.locations.map((l) => [l.id, identity(l)]));
  const templates = new Map(
    source.sheets?.map((s) => [s.playUuid, object(s.template)]),
  );
  const results = group(source.results, (r) => r.playUuid);
  const expansions = group(source.expansions, (e) => e.playUuid);
  const plays: Play[] = [],
    ignored: Play[] = [];
  for (const p of source.plays) {
    const game = games.get(p.gameId)!;
    const t = templates.get(p.uuid),
      d = object(p.data);
    const standings: Standing[] = (results.get(p.uuid) ?? []).map((r) => ({
      player: people.get(r.playerId)!,
      position: r.position,
      npc: r.npc ?? !peopleByDefault.has(r.playerId),
      score: label(r.rawScore),
      rank: r.rank ?? undefined,
      winner: r.winner ?? undefined,
      role: label(r.role),
      team: label(r.team),
      teamRole: label(r.teamRole),
      seat: r.seat ?? undefined,
      starting: !!r.starting,
      first: !!r.newPlayer,
    }));
    const participants = [
      ...new Set(standings.filter((r) => !r.npc).map((r) => r.player)),
    ];
    for (const participant of participants) humans.add(participant.id);
    (p.ignored ? ignored : plays).push({
      uuid: p.uuid,
      game,
      date: p.playedAt,
      place: p.locationId == null ? undefined : places.get(p.locationId),
      minutes: p.minutes ?? 0,
      board: label(p.board),
      teams: p.teams ?? game.teams,
      manualWinner: enabled(d.manualWinner) || enabled(t?.manualWinners),
      scoring: label(d.scoringSetting),
      sheetVersion: label(t?.version),
      scoreType: label(t?.scoreType),
      variant: label(t?.variantLabel) ?? label(t?.variantId),
      template:
        t &&
        fingerprint(
          t.bggId,
          t.version,
          t.scoreType,
          t.variantId,
          t.variantLabel,
          t.langCode,
        ),
      coop: !!game.cooperative,
      ignored: p.ignored,
      copyUuid: p.copyUuid ?? undefined,
      results: standings,
      players: participants,
      winners: standings.filter((r) => r.winner).map((r) => r.player),
      expansions: [
        ...new Set(expansions.get(p.uuid)?.map((e) => games.get(e.gameId)!)),
      ],
      hasNotes: !!p.comments?.trim(),
      extras: extras?.get(p.uuid),
    });
  }
  const newest = (a: Play, b: Play) => b.date.localeCompare(a.date);
  return {
    sample: false,
    me: source.meId == null ? undefined : people.get(source.meId),
    games: [...games.values()],
    players: [...people.values()].filter((p) => humans.has(p.id)),
    locations: [...places.values()],
    plays: plays.sort(newest),
    ignored: ignored.sort(newest),
  };
}

type Row = {
  position: number;
  section: string;
  sectionIndex: number;
  label?: string | null;
  data: unknown;
};
type Cell = {
  rowIndex: number;
  sourceKey?: string;
  resultPosition?: number | null;
  rawScore?: string | null;
};
export function playExtras(
  play: { comments?: string | null; data: unknown },
  sheet: { template: unknown } | undefined,
  rows: Row[],
  cells: Cell[],
): PlayExtras {
  const photos = object(play.data).photoCount;
  const scores = group(cells, (c) => c.rowIndex);
  return {
    notes: play.comments?.trim() || undefined,
    photoCount: typeof photos === "number" ? photos : undefined,
    variant: label(object(sheet?.template).variantLabel),
    rows: sheet
      ? rows.map((r) => ({
          round: r.section === "rounds",
          category: fingerprint(
            r.section,
            r.sectionIndex,
            object(object(r.data).group).templateId,
            object(r.data).templateId,
            object(r.data).repetition,
            r.label,
          ),
          section:
            label(object(object(r.data).group).label) ??
            (r.section === "rounds" ? "Round " : "Group ") +
              (r.sectionIndex + 1),
          label: label(r.label) ?? "Row " + (r.position + 1),
          cells: (scores.get(r.position) ?? []).map((c) => ({
            position: c.resultPosition ?? null,
            key: c.sourceKey,
            value: label(c.rawScore) ?? null,
          })),
        }))
      : undefined,
  };
}

export function sheetDetails(data: {
  sheets: { playUuid: string; template: unknown }[];
  rows: (Row & { playUuid: string })[];
  cells: (Cell & { playUuid: string })[];
}) {
  const rows = group(data.rows, (r) => r.playUuid),
    cells = group(data.cells, (c) => c.playUuid);
  return data.sheets.map((s) => ({
    uuid: s.playUuid,
    rows: playExtras(
      { data: {} },
      s,
      rows.get(s.playUuid) ?? [],
      cells.get(s.playUuid) ?? [],
    ).rows,
  }));
}

export function localExplorer(data: Normalized) {
  const sheets = new Map(data.sheets.map((s) => [s.playUuid, s]));
  const rows = group(data.rows, (r) => r.playUuid),
    cells = group(data.cells, (c) => c.playUuid);
  const library = explore(
    data,
    new Map(
      data.plays.map((p) => [
        p.uuid,
        playExtras(
          p,
          sheets.get(p.uuid),
          rows.get(p.uuid) ?? [],
          cells.get(p.uuid) ?? [],
        ),
      ]),
    ),
  );
  return { ...library, exportedAt: data.summary.exportedAt };
}

export function gamesIn(play: Play) {
  return [...new Set([play.game, ...(play.expansions ?? [])])];
}
export function gameHistory(plays: Play[]) {
  const history = new Map<number, Play[]>();
  for (const play of plays)
    for (const game of gamesIn(play)) {
      if (!history.has(game.id)) history.set(game.id, []);
      history.get(game.id)!.push(play);
    }
  return history;
}

export const libraryTabs = [
  "All",
  "Owned",
  "Played",
  "New",
  "Unplayed",
  "Previously owned",
  "Wishlist",
  "Want to play",
  "Expansions",
  "Favorites",
] as const;
export type LibraryTab = (typeof libraryTabs)[number];
export function inTab(
  game: Game,
  tab: LibraryTab,
  played: boolean,
  favorite: boolean,
  /** My first play of the game is in the selection. */
  fresh = false,
) {
  switch (tab) {
    case "All":
      return true;
    case "New":
      return fresh;
    case "Played":
      return played;
    case "Unplayed":
      return !played;
    case "Expansions":
      return !!game.expansion;
    case "Favorites":
      return favorite;
    default:
      return !!game.copies?.some((copy) => copy.status.includes(tab));
  }
}

/**
 * In team plays the score sheet keeps one column per team. The key of
 * such a cell is the team value of the results (for example "0"), not a
 * player key. Each member of that team shows the team's values.
 */
export function assignCells(
  rows: SheetRow[],
  results: { position: number; team?: string }[],
): SheetRow[] {
  const teams = new Map<string, number[]>();
  for (const r of results)
    if (r.team) teams.set(r.team, [...(teams.get(r.team) ?? []), r.position]);
  if (!teams.size) return rows;
  return rows.map((r) => ({
    ...r,
    cells: r.cells.flatMap((c) => {
      const members = c.position === null && c.key && teams.get(c.key);
      return members ? members.map((position) => ({ ...c, position })) : [c];
    }),
  }));
}
