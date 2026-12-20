import type { Copy, Game, Play } from "./preview";
import type { Bounds } from "./analytics";
import { keyFor, type Preferences } from "./workspace.ts";

// The collection is every copy that you own now or owned before.
export function inCollection(c: Copy) {
  return c.status.includes("Owned") || c.status.includes("Previously owned");
}

// Use the same six decimal places as GameCopy.price. Never round a purchase
// before summing it, including amounts beyond JS safe integer precision.
const scale = 1_000_000n;
export function priceUnits(raw?: string) {
  const match = /^\+?(\d{1,14})(?:\.(\d{1,6}))?$/.exec(raw?.trim() ?? "");
  return match
    ? BigInt(match[1]) * scale + BigInt((match[2] ?? "").padEnd(6, "0"))
    : undefined;
}
export function amountText(value: bigint, format: Preferences["numberFormat"]) {
  const locale =
    format === "1,234.56" ? "en-US" : format === "1.234,56" ? "de-DE" : "fr-FR";
  const whole = (value / scale)
    .toLocaleString(locale)
    .replaceAll("\u202f", " ");
  const fraction = String(value % scale)
    .padStart(6, "0")
    .replace(/0+$/, "")
    .padEnd(2, "0");
  return whole + (locale === "en-US" ? "." : ",") + fraction;
}
function divide(value: bigint, denominator: number) {
  const units = BigInt(denominator);
  return (value + units / 2n) / units;
}
// The plays of one copy. A game with a single copy also gets the plays that
// name no copy, because only that copy can have been played.
export function copyPlays(game: Game, copy: Copy, plays: Play[]) {
  const only = (game.copies?.length ?? 0) === 1;
  return plays.filter(
    (p) =>
      p.game.id === game.id &&
      (p.copyUuid === copy.uuid || (only && !p.copyUuid)),
  );
}
export function costs(copy: Copy, linked: Play[]) {
  const price = priceUnits(copy.price);
  const timed = linked.filter((p) => p.minutes > 0);
  const minutes = timed.reduce((n, p) => n + p.minutes, 0);
  const currency = copy.currency?.trim().toUpperCase() || undefined;
  return {
    price,
    currency,
    linked,
    timed: timed.length,
    minutes,
    perPlay:
      price !== undefined && linked.length
        ? divide(price, linked.length)
        : undefined,
    perHour:
      price !== undefined && minutes ? divide(price * 60n, minutes) : undefined,
  };
}
export type Edition = ReturnType<typeof costs> & {
  game: Game;
  copy: Copy;
  index: number;
};
// Only compare monetary values that share a currency. Missing values sort last.
export function compareCost(
  a: Edition,
  b: Edition,
  field: "price" | "perHour" | "perPlay",
) {
  const x = a[field],
    y = b[field];
  if (x === undefined || !a.currency)
    return y === undefined || !b.currency ? 0 : 1;
  if (y === undefined || !b.currency) return -1;
  return (
    a.currency.localeCompare(b.currency, "en") || (x === y ? 0 : x > y ? -1 : 1)
  );
}
export function spending(copies: Edition[]) {
  const totals = new Map<string, { total: bigint; count: number }>();
  let free = 0,
    unknown = 0,
    unlabelled = 0;
  for (const { price, currency } of copies) {
    if (price === undefined) {
      unknown++;
      continue;
    }
    if (price === 0n) free++;
    if (!currency) {
      unlabelled++;
      continue;
    }
    const group = totals.get(currency) ?? { total: 0n, count: 0 };
    group.total += price;
    group.count++;
    totals.set(currency, group);
  }
  return {
    totals: [...totals].sort(([a], [b]) => a.localeCompare(b, "en")),
    free,
    unknown,
    unlabelled,
    priced: copies.length - unknown,
  };
}

export function acquisitions(
  copies: Edition[],
  bounds: Bounds,
  by: "Month" | "Year",
) {
  const periods = new Map<string, Edition[]>();
  let undated = 0;
  const rows: Edition[] = [];
  for (const item of copies) {
    const day = item.copy.acquired;
    if (!day) {
      undated++;
      continue;
    }
    if (day < bounds.start || (bounds.end && day > bounds.end)) continue;
    rows.push(item);
    const key = day.slice(0, by === "Month" ? 7 : 4);
    if (!periods.has(key)) periods.set(key, []);
    periods.get(key)!.push(item);
  }
  return {
    rows,
    undated,
    periods: [...periods].sort(([a], [b]) => b.localeCompare(a)),
  };
}

function indexPlays(plays: Play[]) {
  const byGame = new Map<number, Play[]>(),
    byCopy = new Map<string, Play[]>();
  const seen = new Set<string>();
  for (const p of plays) {
    if (p.ignored || (p.uuid && seen.has(p.uuid))) continue;
    if (p.uuid) seen.add(p.uuid);
    for (const id of new Set([
      p.game.id,
      ...(p.expansions ?? []).map((g) => g.id),
    ])) {
      if (!byGame.has(id)) byGame.set(id, []);
      byGame.get(id)!.push(p);
    }
    if (p.copyUuid) {
      if (!byCopy.has(p.copyUuid)) byCopy.set(p.copyUuid, []);
      byCopy.get(p.copyUuid)!.push(p);
    }
  }
  return { byGame, byCopy };
}

type Options = {
  games: string[];
  today: string;
  days: number;
  maxUses: number;
};
export function collection(
  games: Game[],
  history: Play[],
  selection: Play[],
  options: Options,
) {
  const lifetime = indexPlays(history),
    scope = indexPlays(selection);
  const allowed = new Set(options.games);
  const titles = games.flatMap((game) => {
    if (allowed.size && !allowed.has(keyFor(game))) return [];
    const copies = (game.copies ?? []).flatMap((copy, index) => {
      if (!inCollection(copy)) return [];
      const linked = copyPlays(
        game,
        copy,
        game.copies?.length === 1
          ? (lifetime.byGame.get(game.id) ?? [])
          : (lifetime.byCopy.get(copy.uuid) ?? []),
      );
      return [{ game, copy, index: index + 1, ...costs(copy, linked) }];
    });
    if (!copies.length) return [];
    const uses = scope.byGame.get(game.id) ?? [];
    const primary = uses.filter((p) => p.game.id === game.id);
    const expansions = uses.filter((p) =>
      p.expansions?.some((g) => g.id === game.id),
    );
    const all = lifetime.byGame.get(game.id) ?? [];
    const last = all.reduce(
      (latest, p) => (p.date > latest ? p.date : latest),
      "",
    );
    const inactive =
      !!last &&
      Date.parse(options.today) - Date.parse(last) >= options.days * 86400000;
    return [{ game, copies, uses, primary, expansions, all, last, inactive }];
  });
  const ratings = titles
    .map((t) => Number(t.game.rating))
    .filter((r) => r > 0 && Number.isFinite(r))
    .sort((a, b) => b - a);
  // Relative threshold because the import does not specify a rating scale.
  const threshold = ratings[Math.ceil(ratings.length / 4) - 1];
  const underplayed = titles.filter(
    (t) =>
      Number(t.game.rating) >= threshold && t.all.length <= options.maxUses,
  );
  const used = titles.filter((t) => t.uses.length);
  const copies = titles.flatMap((t) => t.copies);
  const lists = {
    "All titles": titles,
    "Used in selection": used,
    "Unused in selection": titles.filter((t) => !t.uses.length),
    "Never played": titles.filter((t) => !t.all.length),
    Inactive: titles.filter((t) => t.inactive),
    "Highly rated, underplayed": underplayed,
    "Base games": titles.filter((t) => t.game.base),
    Expansions: titles.filter((t) => t.game.expansion && !t.game.base),
    Cooperative: titles.filter((t) => t.game.cooperative),
  };
  return {
    titles,
    lists,
    copies,
    spend: spending(copies),
    threshold,
    rated: ratings.length,
    utilization: titles.length ? used.length / titles.length : undefined,
  };
}
export type Collection = ReturnType<typeof collection>;
export type TitleList = keyof Collection["lists"];

// Usage refinements of the Library. Each one is a list of collection titles.
export const usages = [
  "Used in selection",
  "Unused in selection",
  "Never played",
  "Inactive",
  "Highly rated, underplayed",
] as const satisfies readonly TitleList[];
export type Usage = (typeof usages)[number];
export function usageIds(data: Collection, usage: Usage) {
  return new Set(data.lists[usage].map((t) => t.game.id));
}
