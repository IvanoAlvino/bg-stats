import { SaxesParser } from "saxes";
import { factsSchema, validId, type Facts } from "../../domain/catalog.ts";

export type Entry =
  | {
      state: "ready";
      facts: Facts;
      ranks: { category: string; rank: number }[];
    }
  | { state: "unavailable" | "invalid" };
type Failure =
  | { state: "pending" | "throttled" | "offline"; retryAfter?: number }
  | { state: "disabled" | "authorization" | "unavailable" | "invalid" };
export type Result = Entry | Failure;
// One reply for a group of IDs. An ID without an entry is unknown to BGG.
export type Batch = { state: "ready"; entries: Map<number, Entry> } | Failure;
export type Access = { enabled: boolean; token?: string };
export function allowed(a: Access) {
  return a.enabled && !!a.token?.trim();
}
// BGG accepts at most 20 things in one request.
export const batchSize = 20;

const named: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
  mdash: "—",
  ndash: "–",
  hellip: "…",
  rsquo: "’",
  lsquo: "‘",
  rdquo: "”",
  ldquo: "“",
};
// BGG descriptions hold HTML character references. The result is plain text
// only. The interface never renders it as HTML.
function plain(text: string) {
  return text
    .replace(
      /&(#x[0-9a-f]{1,6}|#\d{1,7}|[a-z]{2,8});/gi,
      (all, ref: string) => {
        if (ref[0] !== "#") return named[ref.toLowerCase()] ?? all;
        const code =
          ref[1].toLowerCase() === "x"
            ? parseInt(ref.slice(2), 16)
            : Number(ref.slice(1));
        return code > 0 && code <= 0x10ffff && (code < 0xd800 || code > 0xdfff)
          ? String.fromCodePoint(code)
          : "";
      },
    )
    .replace(/[^\S\n]+/g, " ")
    .replace(/ ?\n ?/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim()
    .slice(0, 4000)
    .trim();
}

type Draft = {
  id: number;
  fields: Record<string, string>;
  designers: string[];
  mechanics: string[];
  categories: string[];
  families: string[];
  expansions: { id: number; name: string }[];
  ranks: Map<string, number>;
  votes: Map<number, Record<string, number>>;
  description: string;
};
const cut = (names: string[]) => [...new Set(names)].slice(0, 256);
function finish(d: Draft): Entry {
  const { fields } = d;
  const number = (key: string) =>
    fields[key] === undefined || /^0(?:\.0+)?$/.test(fields[key])
      ? undefined
      : Number(fields[key]);
  // Best: more votes than each other answer. Recommended: Best and
  // Recommended together have more votes than Not Recommended.
  const best: number[] = [],
    recommended: number[] = [];
  for (const [count, v] of [...d.votes].sort(([a], [b]) => a - b)) {
    const b = v.Best ?? 0,
      r = v.Recommended ?? 0,
      n = v["Not Recommended"] ?? 0;
    if (b > r && b > n) best.push(count);
    if (b + r > n) recommended.push(count);
  }
  const description = plain(d.description);
  const facts = factsSchema.safeParse({
    name: fields.name,
    designers: cut(d.designers),
    mechanics: cut(d.mechanics),
    categories: cut(d.categories),
    families: cut(d.families),
    expansions: d.expansions.slice(0, 200),
    bestPlayers: best,
    recommendedPlayers: recommended,
    description: description || undefined,
    minPlayers: number("minplayers"),
    maxPlayers: number("maxplayers"),
    minMinutes: number("minplaytime"),
    maxMinutes: number("maxplaytime"),
    year: number("yearpublished"),
    age: number("minage"),
    rating: number("rating"),
    weight: number("weight"),
  });
  if (!facts.success) return { state: "invalid" };
  return {
    state: "ready",
    facts: facts.data,
    ranks: [...d.ranks].map(([category, rank]) => ({ category, rank })),
  };
}

// Intentionally limited to numeric thing IDs. No free-form URL, search text,
// image, HTML, external entity or remote resource is part of this adapter.
function parse(xml: string, ids: number[]) {
  const parser = new SaxesParser({ xmlns: false });
  const path: string[] = [];
  const entries = new Map<number, Entry>();
  let item: Draft | undefined;
  let players: number | undefined;
  const reject = () => {
    throw Error("Invalid catalog response");
  };
  parser.on("doctype", reject);
  parser.on("opentag", (tag) => {
    path.push(tag.name);
    if (path.length > 32 || path[0] !== "items") reject();
    const key = path.join("/"),
      a = tag.attributes;
    if (key === "items/item") {
      const id = Number(a.id);
      if (
        !ids.includes(id) ||
        a.id !== String(id) ||
        entries.has(id) ||
        !["boardgame", "boardgameexpansion"].includes(a.type)
      )
        reject();
      item = {
        id,
        fields: {},
        designers: [],
        mechanics: [],
        categories: [],
        families: [],
        expansions: [],
        ranks: new Map(),
        votes: new Map(),
        description: "",
      };
      return;
    }
    if (!item) return;
    const { fields, ranks } = item;
    if (key === "items/item/name" && a.type === "primary")
      fields.name = a.value;
    if (key === "items/item/link" && a.value) {
      if (a.type === "boardgamedesigner") item.designers.push(a.value);
      if (a.type === "boardgamemechanic") item.mechanics.push(a.value);
      if (a.type === "boardgamecategory") item.categories.push(a.value);
      if (a.type === "boardgamefamily") item.families.push(a.value);
      // An inbound link on an expansion points to its base game.
      const linked = Number(a.id);
      if (
        a.type === "boardgameexpansion" &&
        a.inbound !== "true" &&
        validId(linked) &&
        a.value.length <= 512
      )
        item.expansions.push({ id: linked, name: a.value });
    }
    if (
      path.length === 3 &&
      [
        "minplayers",
        "maxplayers",
        "minplaytime",
        "maxplaytime",
        "yearpublished",
        "minage",
      ].includes(tag.name)
    ) {
      if (!a.value) reject();
      fields[tag.name] = a.value;
    }
    if (key === "items/item/poll")
      players = a.name === "suggested_numplayers" ? 0 : undefined;
    // A count such as "4+" is not a single player count.
    if (key === "items/item/poll/results" && players !== undefined)
      players = /^[1-9]\d?$/.test(a.numplayers) ? Number(a.numplayers) : 0;
    if (key === "items/item/poll/results/result" && players) {
      const n = Number(a.numvotes);
      if (a.value && Number.isInteger(n) && n >= 0 && item.votes.size < 100) {
        const row = item.votes.get(players) ?? {};
        row[a.value] = n;
        item.votes.set(players, row);
      }
    }
    if (key === "items/item/statistics/ratings/average")
      fields.rating = a.value;
    if (key === "items/item/statistics/ratings/averageweight")
      fields.weight = a.value;
    if (
      key === "items/item/statistics/ratings/ranks/rank" &&
      a.value !== "Not Ranked"
    ) {
      const n = Number(a.value);
      if (
        !a.name ||
        a.name.length > 128 ||
        !validId(n) ||
        ranks.has(a.name) ||
        ranks.size >= 100
      )
        reject();
      ranks.set(a.name, n);
    }
  });
  const text = (value: string) => {
    if (item && path.join("/") === "items/item/description")
      item.description += value;
  };
  parser.on("text", text);
  parser.on("cdata", text);
  parser.on("closetag", () => {
    if (path.length === 2 && item) {
      entries.set(item.id, finish(item));
      item = undefined;
    }
    if (path.length === 3) players = undefined;
    path.pop();
  });
  parser.write(xml).close();
  return entries;
}

const limit = 4 * 1_048_576;
async function read(response: Response) {
  const reader = response.body?.getReader();
  if (!reader) throw Error();
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let xml = "",
    size = 0;
  while (true) {
    const chunk = await reader.read();
    if (chunk.done) return xml + decoder.decode();
    size += chunk.value.byteLength;
    if (size > limit) {
      await reader.cancel();
      throw Error();
    }
    xml += decoder.decode(chunk.value, { stream: true });
  }
}
function retry(response: Response, now: number) {
  const value = response.headers.get("retry-after");
  if (!value) return;
  const ms = /^\d+$/.test(value)
    ? Number(value) * 1000
    : Date.parse(value) - now;
  if (Number.isFinite(ms) && ms > 0) return Math.min(ms, 365 * 86400000);
}

// One fixed GET to the BGG XML API. Returns the XML text or the failure.
async function request(
  path: string,
  access: Access,
  transport: typeof fetch,
  now: number,
): Promise<{ state: "ready"; xml: string } | Failure> {
  if (!allowed(access)) return { state: "disabled" };
  let res: Response;
  try {
    res = await transport("https://boardgamegeek.com/xmlapi2/" + path, {
      method: "GET",
      redirect: "error",
      credentials: "omit",
      cache: "no-store",
      signal: AbortSignal.timeout(20000),
      headers: {
        Accept: "application/xml",
        Authorization: "Bearer " + access.token,
      },
    });
  } catch {
    return { state: "offline" };
  }
  try {
    if (res.redirected) return { state: "invalid" };
    if (res.status === 401 || res.status === 403)
      return { state: "authorization" };
    if (res.status === 404) return { state: "unavailable" };
    if (res.status === 202 || res.status === 429 || res.status >= 500)
      return {
        state:
          res.status === 202
            ? "pending"
            : res.status === 429
              ? "throttled"
              : "offline",
        retryAfter: retry(res, now),
      };
    if (
      res.status !== 200 ||
      !/^(application|text)\/xml(?:;|$)/i.test(
        res.headers.get("content-type") ?? "",
      ) ||
      Number(res.headers.get("content-length")) > limit
    )
      return { state: "invalid" };
    return { state: "ready", xml: await read(res) };
  } catch {
    return { state: "invalid" };
  } finally {
    if (!res.bodyUsed) await res.body?.cancel().catch(() => {});
  }
}
export async function lookupMany(
  ids: number[],
  access: Access,
  transport: typeof fetch,
  now = Date.now(),
): Promise<Batch> {
  if (!allowed(access)) return { state: "disabled" };
  if (
    !ids.length ||
    ids.length > batchSize ||
    !ids.every(validId) ||
    new Set(ids).size !== ids.length
  )
    return { state: "unavailable" };
  const reply = await request(
    "thing?id=" + ids.join(",") + "&stats=1",
    access,
    transport,
    now,
  );
  if (reply.state !== "ready") return reply;
  try {
    return { state: "ready", entries: parse(reply.xml, ids) };
  } catch {
    return { state: "invalid" };
  }
}

export type HotGame = {
  id: number;
  position: number;
  name: string;
  year?: number;
};
export type HotList = { state: "ready"; games: HotGame[] } | Failure;
// The games that are popular on BGG now. The request carries no parameter
// from the library. Thumbnails are ignored.
export async function hotList(
  access: Access,
  transport: typeof fetch,
  now = Date.now(),
): Promise<HotList> {
  const reply = await request("hot?type=boardgame", access, transport, now);
  if (reply.state !== "ready") return reply;
  try {
    const parser = new SaxesParser({ xmlns: false });
    const path: string[] = [];
    const games = new Map<number, HotGame>();
    let game: HotGame | undefined;
    const reject = () => {
      throw Error("Invalid hot list");
    };
    parser.on("doctype", reject);
    parser.on("opentag", (tag) => {
      path.push(tag.name);
      if (path.length > 32 || path[0] !== "items") reject();
      const key = path.join("/"),
        a = tag.attributes;
      if (key === "items/item") {
        const id = Number(a.id),
          position = Number(a.rank);
        if (!validId(id) || !validId(position) || games.has(id)) reject();
        game = { id, position, name: "" };
      }
      if (!game) return;
      if (key === "items/item/name" && a.value)
        game.name = a.value.trim().slice(0, 512);
      if (key === "items/item/yearpublished" && validId(Number(a.value)))
        game.year = Number(a.value);
    });
    parser.on("closetag", () => {
      if (path.length === 2 && game) {
        if (game.name && games.size < 100) games.set(game.id, game);
        game = undefined;
      }
      path.pop();
    });
    parser.write(reply.xml).close();
    return {
      state: "ready",
      games: [...games.values()].sort((a, b) => a.position - b.position),
    };
  } catch {
    return { state: "invalid" };
  }
}
export async function lookup(
  id: number,
  access: Access,
  transport: typeof fetch,
  now = Date.now(),
): Promise<Result> {
  const batch = await lookupMany([id], access, transport, now);
  return batch.state === "ready"
    ? (batch.entries.get(id) ?? { state: "unavailable" })
    : batch;
}
