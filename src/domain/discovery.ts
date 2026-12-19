import type { Game, Play } from "./preview";
import type { Candidate, CatalogRecord } from "./catalog";
import { validId } from "./catalog.ts";
import { keyFor, normalizeSearch } from "./workspace.ts";
import { gameHistory } from "./explorer.ts";

export type Choices = {
  players?: number;
  minutes?: number;
  style?: string;
  complexity?: string;
  scope?: string;
  expansions?: boolean;
  unknown?: boolean;
  priority?: string;
  designer?: string;
};
export type DiscoveryInput = {
  games: Game[];
  all: Play[];
  plays: Play[];
  selectedGames: string[];
  buy: boolean;
  choices: Choices;
  query: string;
  records: CatalogRecord[];
  // Top ranked BGG games outside the library, for Buy ideas.
  candidates?: Candidate[];
};
export const external = "BGG top ranked",
  hot = "BGG hot games";
export const outsideLibrary = (scope?: string) =>
  scope === external || scope === hot;
const owned = (g: Game) => g.copies?.some((c) => c.status.includes("Owned"));
const marked = (g: Game, status: string) =>
  g.copies?.some((c) => c.status.includes(status));
function range(min?: number, max?: number) {
  return min && max
    ? min === max
      ? String(min)
      : min + "–" + max
    : min
      ? min + "+"
      : max
        ? "≤" + max
        : undefined;
}

// Catalog facts fill gaps only. Preserve the local game and all its identifiers.
export function describe(
  game: Game,
  record?: CatalogRecord,
  candidate?: Candidate,
) {
  const facts = record?.facts;
  const min = game.minPlayers ?? facts?.minPlayers,
    max = game.maxPlayers ?? facts?.maxPlayers;
  const short = game.minMinutes ?? facts?.minMinutes,
    long = game.maxMinutes ?? facts?.maxMinutes;
  const designers = game.designerNames?.length
    ? game.designerNames
    : game.designers
      ? [game.designers]
      : (facts?.designers ?? []);
  const id = record ? record.id : game.bggId;
  return {
    game,
    record,
    id: validId(id) ? id : undefined,
    min,
    max,
    short,
    long,
    designers: [...new Set(designers)],
    mechanics: facts?.mechanics ?? [],
    weight: facts?.weight,
    best: facts?.bestPlayers ?? [],
    // Set for a game that is not in the library.
    candidate,
    players: range(min, max),
    time: range(short, long),
  };
}
type Item = ReturnType<typeof describe>;
function fit(item: Item, choices: Choices) {
  const { players, minutes, complexity, style } = choices;
  const { min, max, short, long, game, weight } = item;
  const unknown: string[] = [];
  if (players) {
    if ((min && min > players) || (max && max < players)) return;
    if (!min || !max) unknown.push("player range");
  }
  if (minutes) {
    if ((short && short > minutes) || (long && long > minutes)) return;
    if (!long) unknown.push("duration");
  }
  if (style && style !== "Any style") {
    if (game.cooperative === undefined) unknown.push("play style");
    else if (game.cooperative !== (style === "Cooperative")) return;
  }
  if (complexity && complexity !== "Any weight") {
    if (!weight) unknown.push("weight");
    else if (
      complexity !== (weight < 2 ? "Light" : weight < 3.5 ? "Medium" : "Heavy")
    )
      return;
  }
  return unknown;
}

export function discover(input: DiscoveryInput) {
  const { games, plays, choices, buy } = input;
  const all = input.all.filter((p) => !p.ignored);
  const history = gameHistory(all),
    selected = gameHistory(plays.filter((p) => !p.ignored));
  const ids = new Set(input.selectedGames);
  const records = new Map(input.records.map((r) => [r.uuid, r]));
  const items = games.map((g) =>
    describe(g, g.uuid ? records.get(g.uuid) : undefined),
  );
  // A game outside the library gets a negative ID, away from the local IDs.
  const outside = (
    buy && outsideLibrary(choices.scope)
      ? (input.candidates ?? []).filter((c) =>
          choices.scope === hot ? c.hot : c.top,
        )
      : []
  ).map((c) =>
    describe(
      {
        id: -c.id,
        name: c.name,
        year: c.year ? String(c.year) : undefined,
        bggId: c.id,
        cooperative: c.facts?.mechanics.includes("Cooperative Game"),
        copies: [],
      },
      { uuid: "", id: c.id, manual: false, state: "ready", facts: c.facts },
      c,
    ),
  );
  // Taste: designers of played games and the mechanics with the most plays.
  const played = items.filter((i) => history.get(i.game.id)?.length);
  const favorites = new Set(played.flatMap((i) => i.designers));
  const weightOf = new Map<string, number>();
  for (const i of played)
    for (const m of i.mechanics)
      weightOf.set(
        m,
        (weightOf.get(m) ?? 0) + Math.min(10, history.get(i.game.id)!.length),
      );
  const usual = new Set(
    [...weightOf]
      .sort(([a, x], [b, y]) => y - x || a.localeCompare(b, "en"))
      .slice(0, 8)
      .map(([m]) => m),
  );
  const library = items.filter((i) => owned(i.game));
  const ownedIds = new Set(library.map((i) => i.id).filter(validId));
  const query = normalizeSearch(input.query);
  const pool =
    buy && outsideLibrary(choices.scope)
      ? outside
      : items.filter(({ game, id }) =>
          buy
            ? !owned(game) && !(id && ownedIds.has(id))
            : choices.scope === "All games" || owned(game),
        );
  const gap =
    buy &&
    !!(choices.players || choices.minutes) &&
    !library.some(
      (i) =>
        (!i.game.expansion || i.game.base) && fit(i, choices)?.length === 0,
    );
  let uncertain = 0;
  const matches = pool.flatMap((item) => {
    const { game, designers } = item;
    if (ids.size && !ids.has(keyFor(game))) return [];
    if (!normalizeSearch([game.name, ...designers].join(" ")).includes(query))
      return [];
    if (choices.designer && !designers.includes(choices.designer)) return [];
    const wish = marked(game, "Wishlist") || marked(game, "Want to buy");
    if (choices.scope === "Wishlist" && !wish) return [];
    const unknown = fit(item, choices);
    if (!unknown) return [];
    const lifetime = history.get(game.id) ?? [];
    const expansionOnly = !!game.expansion && !game.base;
    let base: Game | undefined;
    if (expansionOnly) {
      if (!choices.expansions) return [];
      const bases = lifetime
        .filter((p) => p.game.id !== game.id)
        .map((p) => p.game);
      base = bases.find((g) => owned(g));
      if (!base) {
        if (bases.length) return [];
        unknown.push("required base game");
      }
    }
    if (unknown.length) {
      uncertain++;
      if (!choices.unknown) return [];
    }
    const evidence = selected.get(game.id) ?? [];
    const group = choices.players
      ? evidence.filter((p) => p.players.length === choices.players)
      : evidence;
    const timed = group.filter((p) => p.minutes > 0);
    const actual = timed.length
      ? Math.round(timed.reduce((n, p) => n + p.minutes, 0) / timed.length)
      : undefined;
    const reasons: string[] = [];
    let score = 1;
    function add(n: number, reason: string) {
      score += n;
      reasons.push(reason);
    }
    if (!unknown.length && (choices.players || choices.minutes))
      add(3, "Fits your table");
    if (choices.players && item.best.includes(choices.players))
      add(2, "Best with " + choices.players + " players");
    if (wish && buy) add(6, "On your wishlist");
    if (item.candidate) {
      const { rank, hot: position } = item.candidate;
      const known = designers.filter((d) => favorites.has(d));
      if (known.length) add(3, "By " + known[0] + ", a designer you play");
      const shared = item.mechanics.filter((m) => usual.has(m));
      if (shared.length)
        add(
          Math.min(4, shared.length),
          "Mechanics you play: " + shared.slice(0, 3).join(", "),
        );
      if (choices.scope === hot && position) {
        add(
          Math.max(1, 3 - Math.floor((position - 1) / 17)),
          "Not in your library · #" + position + " on the BGG hot list",
        );
        if (rank) reasons.push("BGG rank #" + rank);
      } else if (rank) {
        add(
          Math.max(0, 3 - Math.floor((rank - 1) / 100)),
          "Not in your library · BGG rank #" + rank,
        );
        if (position) add(1, "On the BGG hot list");
      }
    }
    if (marked(game, "Want to play") && !buy) add(4, "Marked want to play");
    if (gap && !unknown.length && !expansionOnly)
      add(3, "No confirmed fit among owned games");
    if (!buy) {
      const boost = choices.priority === "Less played" ? 3 : 1;
      if (!lifetime.length) add(5 * boost, "No recorded plays");
      else if (!evidence.length) add(3 * boost, "Unused in this selection");
      else if (evidence.length <= 3)
        add(2 * boost, "Rarely played in this selection");
    }
    if (group.length)
      add(
        (choices.priority === "Group history" ? 4 : 1) *
          Math.min(4, group.length),
        group.length + " matching " + (group.length === 1 ? "play" : "plays"),
      );
    if (base) reasons.push("Played with " + base.name + " · owned");
    if (!reasons.length)
      reasons.push(
        buy
          ? "Unowned title in your library"
          : owned(game)
            ? "In your collection"
            : "In your library",
      );
    return [
      {
        ...item,
        score,
        reasons,
        unknown,
        evidence: group,
        actual,
        timed: timed.length,
        lifetime: lifetime.length,
        expansionOnly,
      },
    ];
  });
  matches.sort(
    (a, b) =>
      a.unknown.length - b.unknown.length ||
      b.score - a.score ||
      a.game.name.localeCompare(b.game.name, "en") ||
      a.game.id - b.game.id,
  );
  return { matches, pool: pool.length, uncertain, items };
}
export type Pick = ReturnType<typeof discover>["matches"][number];
export function draw(items: Pick[], weighted: boolean, random = Math.random) {
  if (!items.length) return;
  const weight = (p: Pick) => (weighted ? p.score / (1 + p.unknown.length) : 1);
  let ticket = random() * items.reduce((n, p) => n + weight(p), 0);
  for (const item of items) {
    ticket -= weight(item);
    if (ticket < 0) return item;
  }
  return items.at(-1);
}
