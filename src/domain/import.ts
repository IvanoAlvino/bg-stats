import { z } from "zod";
import type { Prisma } from "@prisma/client";

export const maxBytes = 32 * 1024 * 1024;
export class InvalidBackup extends Error {}
function invalid(path: string, reason: string): never {
  throw new InvalidBackup(`${path}: ${reason}`);
}

const int = z.int32();
const key = z.guid().transform((v) => v.toLowerCase());
const named = z.object({
  id: int,
  uuid: key,
  name: z.string().min(1).max(512),
  metaData: z.unknown().optional(),
});
const optionalText = z.string().nullish();
const flag = z
  .union([z.boolean(), z.literal(0), z.literal(1)])
  .transform(Boolean)
  .nullish();
const rawScore = z.union([z.number(), z.string()]).nullish();
const result = z.object({
  playerRefId: int,
  score: rawScore,
  winner: flag,
  rank: int.nullish(),
  role: optionalText,
  team: optionalText,
  teamRole: optionalText,
  seatOrder: int.nullish(),
  startPlayer: flag,
  newPlayer: flag,
  metaData: z.unknown().optional(),
});
const localDate = z.iso.date();
const date = z
  .string()
  .refine(
    (v) =>
      localDate.safeParse(v).success ||
      z.iso
        .datetime({ local: true, offset: true })
        .safeParse(v.replace(" ", "T")).success,
  );
const copy = z.object({
  uuid: key,
  statusOwned: flag,
  statusWishlist: flag,
  metaData: z.unknown().optional(),
});
const source = z.object({
  userInfo: z.object({
    meRefId: int.nullish(),
    appVersion: z.string().max(80).nullish(),
    exportDate: date.nullish(),
  }),
  games: z.array(
    named.extend({
      copies: z.array(copy).default([]),
      bggId: int.nullish(),
      isBaseGame: flag,
      isExpansion: flag,
      cooperative: flag,
      highestWins: flag,
      noPoints: flag,
    }),
  ),
  players: z.array(named.extend({ isAnonymous: flag })),
  locations: z.array(named),
  plays: z.array(
    z.object({
      uuid: key,
      gameRefId: int,
      locationRefId: int.nullish(),
      playDate: date,
      durationMin: int.nonnegative().nullish(),
      ignored: flag,
      usesTeams: flag,
      comments: optionalText,
      board: optionalText,
      metaData: z.unknown().optional(),
      scoresheet: z.unknown().optional(),
      playerScores: z.array(result),
      expansionPlays: z.array(z.object({ gameRefId: int })).default([]),
    }),
  ),
  tags: z.array(named).optional(),
  groups: z.array(named).optional(),
  challenges: z.array(z.record(z.string(), z.unknown())).optional(),
});

const row = z.object({
  label: optionalText,
  scores: z.record(z.string().max(128), rawScore).default({}),
});
const section = z.object({ rows: z.array(row) });
const sheet = z
  .object({
    groups: z.array(section).optional(),
    rounds: z.array(section).optional(),
  })
  .refine((s) => !!s.groups || !!s.rounds);

type RecordData = Record<string, unknown>;
function object(v: unknown): v is RecordData {
  return !!v && typeof v === "object" && !Array.isArray(v);
}
function read(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    throw new InvalidBackup("Invalid JSON. Choose a BG Stats JSON export.");
  }
}
// Bound both the outer document and decoded metadata. Avoid recursive parsing of arbitrary notes.
function budget() {
  let left = 1_500_000;
  function check(v: unknown, depth = 0) {
    if (--left < 0 || depth > 32)
      throw new InvalidBackup("Backup exceeds the supported complexity limit.");
    if (typeof v === "string" && (v.includes("\0") || !v.isWellFormed()))
      throw new InvalidBackup("Invalid text encoding in backup.");
    if (typeof v === "number" && !Number.isFinite(v))
      throw new InvalidBackup("Invalid numeric value in backup.");
    if (Array.isArray(v)) {
      for (const item of v) check(item, depth + 1);
    } else if (object(v)) {
      for (const k of Object.keys(v)) {
        check(k, depth + 1);
        check(v[k], depth + 1);
      }
    }
  }
  return check;
}

function fields(v: RecordData, keys: string[]) {
  return Object.fromEntries(
    keys.filter((k) => Object.hasOwn(v, k)).map((k) => [k, v[k]]),
  ) as Prisma.InputJsonObject;
}
function numeric(value: unknown, whole = 20, fraction = 8) {
  const text = String(value ?? "").trim();
  return new RegExp(`^[+-]?\\d{1,${whole}}(?:\\.\\d{1,${fraction}})?$`).test(
    text,
  )
    ? text
    : null;
}
function unique<T extends { uuid: string; id?: number }>(
  items: T[],
  path: string,
) {
  const ids = new Map<number, T>(),
    uuids = new Set<string>();
  items.forEach((v, i) => {
    if (uuids.has(v.uuid)) invalid(`${path}[${i}].uuid`, "Duplicate UUID.");
    uuids.add(v.uuid);
    if (v.id !== undefined) {
      if (ids.has(v.id)) invalid(`${path}[${i}].id`, "Duplicate identifier.");
      ids.set(v.id, v);
    }
  });
  return ids;
}
export function normalize(text: string) {
  const check = budget();
  const raw = read(text);
  check(raw);
  const parsed = source.safeParse(raw);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    invalid(
      issue.path.join(".") || "Backup",
      "Missing or invalid field. Choose a full BG Stats export.",
    );
  }
  const b = parsed.data;
  const original = raw as Record<string, RecordData[]>;
  const warnings = new Map<string, number>();
  const warn = (message: string) =>
    warnings.set(message, (warnings.get(message) ?? 0) + 1);
  function decoded(v: unknown, label: string) {
    if (v == null || v === "") return {};
    if (typeof v === "string") {
      try {
        v = read(v);
      } catch {
        warn(`Unreadable ${label}`);
        return {};
      }
      check(v);
    }
    if (!object(v)) {
      warn(`Invalid ${label}`);
      return {};
    }
    return v;
  }
  const meta = (v: unknown) => decoded(v, "metadata");
  const gamesById = unique(b.games, "games");
  const playersById = unique(b.players, "players");
  const locationsById = unique(b.locations, "locations");
  unique(b.plays, "plays");
  const tagIds = unique(b.tags ?? [], "tags");
  function tagLinks(item: RecordData) {
    if (!Array.isArray(item.tags)) return [];
    return item.tags.flatMap((link) => {
      if (
        !object(link) ||
        typeof link.tagRefId !== "number" ||
        !tagIds.has(link.tagRefId)
      ) {
        warn("Unknown tag reference");
        return [];
      }
      return [
        {
          tagRefId: link.tagRefId,
          metadata: fields(meta(link.metaData), ["date"]),
        },
      ];
    });
  }
  unique(b.groups ?? [], "groups");
  const meId = playersById.has(b.userInfo.meRefId ?? NaN)
    ? b.userInfo.meRefId
    : null;
  if (meId == null) warn("Personal player could not be identified");
  if (!b.userInfo.exportDate) warn("Missing export date");
  if (!/^v?6\.15\.1\b/.test(b.userInfo.appVersion ?? ""))
    warn("Unverified export version");
  if (b.challenges?.length)
    warn("Imported challenges preserved without progress rules");
  for (const name of ["tags", "groups", "challenges"] as const)
    if (!b[name]) warn(`Missing optional section · ${name}`);

  const copies: Prisma.GameCopyCreateManyInput[] = [];
  const games = b.games.map((g, i) => {
    for (const [j, c] of g.copies.entries()) {
      const m = meta(c.metaData);
      const acquired = localDate.safeParse(m.AcquisitionDate);
      const price = numeric(m.PricePaid, 14, 6);
      if (m.PricePaid && !price) warn("Unrecognized purchase price");
      if (m.AcquisitionDate && !acquired.success)
        warn("Unrecognized acquisition date");
      const sourceCopy = (original.games[i].copies as RecordData[])[j];
      copies.push({
        uuid: c.uuid,
        gameId: g.id,
        owned: c.statusOwned ?? false,
        wishlist: c.statusWishlist ?? false,
        acquiredOn: acquired.success
          ? new Date(acquired.data + "T00:00:00Z")
          : null,
        price,
        currency:
          typeof m.PricePaidCurrency === "string"
            ? m.PricePaidCurrency || null
            : null,
        data: {
          ...fields(sourceCopy, [
            "statusPrevOwned",
            "statusForTrade",
            "statusPreordered",
            "statusWantInTrade",
            "statusWantToBuy",
            "statusWantToPlay",
            "wishlistStatus",
            "gameName",
            "versionName",
            "year",
            "bggCollId",
            "bggVersionId",
            "urlImage",
            "urlThumb",
          ]),
          metadata: fields(m, [
            "AcquisitionDate",
            "PricePaid",
            "PricePaidCurrency",
            "AcquiredFrom",
            "VersionPublishers",
            "VersionLanguages",
            "Rating",
            "PrivateComment",
            "PublicComment",
            "WishlistComment",
            "InventoryLocation",
            "Quantity",
          ]),
        },
      });
    }
    return {
      id: g.id,
      uuid: g.uuid,
      name: g.name,
      bggId: g.bggId,
      baseGame: g.isBaseGame,
      expansion: g.isExpansion,
      cooperative: g.cooperative,
      highestWins: g.highestWins,
      noPoints: g.noPoints,
      data: {
        ...fields(original.games[i], [
          "designers",
          "bggName",
          "bggYear",
          "minPlayerCount",
          "maxPlayerCount",
          "minPlayTime",
          "maxPlayTime",
          "minAge",
          "rating",
          "urlImage",
          "urlThumb",
          "usesTeams",
          "previouslyPlayedAmount",
        ]),
        metadata: fields(meta(g.metaData), [
          "CollectionHistory",
          "GameAddedRoles",
          "GameAddedBoards",
          "GameAddedExpansions",
        ]),
      },
    };
  });
  unique(copies, "copies");
  const copyGame = new Map(copies.map((c) => [c.uuid, c.gameId]));
  const players = b.players.map((p, i) => ({
    id: p.id,
    uuid: p.uuid,
    name: p.name,
    anonymous: p.isAnonymous ?? false,
    npc: !!flag.safeParse(meta(p.metaData).isNpc).data,
    data: { tags: tagLinks(original.players[i]) },
  }));
  const locations = b.locations.map((l) => ({
    id: l.id,
    uuid: l.uuid,
    name: l.name,
    data: fields(meta(l.metaData), ["defaultPlayers"]),
  }));
  const results: Prisma.PlayResultCreateManyInput[] = [],
    expansions: Prisma.ExpansionUseCreateManyInput[] = [],
    sheets: Prisma.ScoreSheetCreateManyInput[] = [],
    rows: Prisma.ScoreRowCreateManyInput[] = [],
    cells: Prisma.ScoreCellCreateManyInput[] = [];
  const plays = b.plays.map((p, i) => {
    const path = `plays[${i}]`,
      playUuid = p.uuid;
    if (!gamesById.has(p.gameRefId))
      invalid(path + ".gameRefId", "Unknown game.");
    const locationId =
      p.locationRefId != null && locationsById.has(p.locationRefId)
        ? p.locationRefId
        : null;
    if (p.locationRefId != null && locationId === null)
      warn("Unknown location");
    const m = meta(p.metaData);
    const copy =
      typeof m.playGameCopyUuid === "string"
        ? m.playGameCopyUuid.toLowerCase()
        : null;
    const copyUuid = copy && copyGame.get(copy) === p.gameRefId ? copy : null;
    if (copy && !copyUuid) warn("Unresolved game copy");
    const matches = new Map<string, number | null>();
    p.playerScores.forEach((r, position) => {
      const player = playersById.get(r.playerRefId);
      if (!player)
        invalid(
          `${path}.playerScores[${position}].playerRefId`,
          "Unknown player.",
        );
      const metadata = meta(r.metaData);
      const scoreUuid =
        typeof metadata.scoreUuid === "string"
          ? metadata.scoreUuid.toLowerCase()
          : null;
      for (const id of new Set([player.uuid, scoreUuid]))
        if (id) matches.set(id, matches.has(id) ? null : position);
      const score = numeric(r.score);
      if (r.score != null && String(r.score).trim() && !score)
        warn("Non-numeric player score");
      results.push({
        playUuid,
        position,
        playerId: r.playerRefId,
        scoreUuid,
        rawScore: r.score == null ? null : String(r.score),
        score,
        rank: r.rank && r.rank > 0 ? r.rank : null,
        winner: r.winner,
        role: r.role,
        team: r.team,
        teamRole: r.teamRole,
        seat: r.seatOrder && r.seatOrder > 0 ? r.seatOrder : null,
        starting: r.startPlayer,
        newPlayer: r.newPlayer,
        npc: flag.safeParse(metadata.isNpc).data,
      });
    });
    p.expansionPlays.forEach((e, position) => {
      if (!gamesById.has(e.gameRefId))
        invalid(
          `${path}.expansionPlays[${position}].gameRefId`,
          "Unknown expansion.",
        );
      expansions.push({ playUuid, position, gameId: e.gameRefId });
    });

    if (p.scoresheet) {
      const rawSheet = decoded(p.scoresheet, "score sheet");
      const parsedSheet = sheet.safeParse(rawSheet);
      if (!parsedSheet.success) warn("Skipped unsupported score sheet");
      else {
        sheets.push({
          playUuid,
          template: fields(rawSheet, [
            "bggId",
            "version",
            "langCode",
            "scoreType",
            "variantId",
            "variantLabel",
            "manualWinners",
            "bestScore",
          ]),
        });
        let position = 0;
        for (const kind of ["groups", "rounds"] as const) {
          for (const [sectionIndex, group] of (
            parsedSheet.data[kind] ?? []
          ).entries()) {
            const originalGroup = (rawSheet[kind] as RecordData[])[
              sectionIndex
            ];
            group.rows.forEach((r, j) => {
              const rowIndex = position++;
              rows.push({
                playUuid,
                position: rowIndex,
                section: kind,
                sectionIndex,
                label: r.label,
                data: {
                  ...fields((originalGroup.rows as RecordData[])[j], [
                    "templateId",
                    "repetition",
                    "negative",
                    "isExtra",
                    "repeatable",
                    "color",
                  ]),
                  group: fields(originalGroup, [
                    "templateId",
                    "repetition",
                    "hasSubTotal",
                    "label",
                    "isExtra",
                  ]),
                },
              });
              for (const [sourceKey, v] of Object.entries(r.scores)) {
                const resultPosition =
                  matches.get(sourceKey.toLowerCase()) ?? null;
                // In team plays a cell key can be a team value, such as "0".
                const team = p.playerScores.some((r) => r.team === sourceKey);
                if (resultPosition === null && !team)
                  warn("Unmatched score sheet cell");
                cells.push({
                  playUuid,
                  rowIndex,
                  sourceKey,
                  resultPosition,
                  rawScore: v == null ? null : String(v),
                  score: numeric(v),
                });
              }
            });
          }
        }
      }
    }
    return {
      uuid: playUuid,
      gameId: p.gameRefId,
      playedAt: p.playDate,
      minutes: p.durationMin || null,
      locationId,
      copyUuid,
      ignored: p.ignored ?? false,
      teams: p.usesTeams,
      board: p.board,
      comments: p.comments,
      data: {
        ...fields(original.plays[i], [
          "bggId",
          "entryDate",
          "modificationDate",
          "scoringSetting",
          "manualWinner",
          "rounds",
          "rating",
        ]),
        photoCount: Array.isArray(original.plays[i].playImages)
          ? original.plays[i].playImages.length
          : 0,
        tags: tagLinks(original.plays[i]),
        metadata: fields(m, [
          "playUsedGameCopy",
          "playGameCopyUuid",
          "playGameOwnerUuid",
          "playGameBggVersion",
        ]),
      },
    };
  });
  const active = plays.filter((p) => !p.ignored);
  const dates = active.map((p) => p.playedAt.slice(0, 10)).sort();
  const summary = {
    version: b.userInfo.appVersion ?? null,
    exportedAt: b.userInfo.exportDate ?? null,
    first: dates[0] ?? null,
    last: dates.at(-1) ?? null,
    counts: {
      games: games.length,
      copies: copies.length,
      players: players.length,
      locations: locations.length,
      plays: plays.length,
      results: results.length,
      expansions: expansions.length,
      sheets: sheets.length,
    },
    active: active.length,
    withDuration: active.filter((p) => p.minutes).length,
    withLocation: active.filter((p) => p.locationId != null).length,
    withScores: results.filter((r) => r.score != null).length,
    owned: copies.filter((c) => c.owned).length,
    priced: copies.filter((c) => c.owned && c.price != null).length,
    warnings: [...warnings].map(([message, count]) => ({ message, count })),
  };
  const extras = fields(raw as RecordData, ["tags", "groups", "challenges"]);
  return {
    games,
    copies,
    players,
    locations,
    plays,
    results,
    expansions,
    sheets,
    rows,
    cells,
    meId: meId ?? null,
    summary,
    extras,
  };
}
export type Normalized = ReturnType<typeof normalize>;
export type Summary = Normalized["summary"];
export type LastImport = {
  summary: Summary;
  importedAt: string;
  revision: number;
};
export type Review = {
  summary: Summary;
  current: LastImport | null;
  token: string;
  older: boolean;
  removed: {
    games: number;
    players: number;
    plays: number;
    copies: number;
    locations: number;
  };
};
