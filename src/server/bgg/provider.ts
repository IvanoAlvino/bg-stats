import { SaxesParser } from "saxes";
import { factsSchema, validId, type Facts } from "../../domain/catalog.ts";

export type Result =
  | {
      state: "ready";
      facts: Facts;
      ranks: { category: string; rank: number }[];
    }
  | { state: "pending" | "throttled" | "offline"; retryAfter?: number }
  | { state: "disabled" | "authorization" | "unavailable" | "invalid" };
export type Access = { verified: boolean; enabled: boolean; token?: string };
export function allowed(a: Access) {
  return a.verified && a.enabled && !!a.token?.trim();
}

// Intentionally limited to one numeric thing ID. No free-form URL, search text,
// image, HTML, external entity or remote resource is part of this adapter.
function parse(xml: string, id: number): Result {
  const parser = new SaxesParser({ xmlns: false });
  const path: string[] = [];
  const fields: Record<string, string> = {};
  const designers: string[] = [],
    mechanics: string[] = [],
    categories: string[] = [];
  const ranks = new Map<string, number>();
  let items = 0;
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
      if (
        ++items > 1 ||
        a.id !== String(id) ||
        !["boardgame", "boardgameexpansion"].includes(a.type)
      )
        reject();
    }
    if (key === "items/item/name" && a.type === "primary")
      fields.name = a.value;
    if (key === "items/item/link" && a.value) {
      if (a.type === "boardgamedesigner") designers.push(a.value);
      if (a.type === "boardgamemechanic") mechanics.push(a.value);
      if (a.type === "boardgamecategory") categories.push(a.value);
    }
    if (
      path.length === 3 &&
      path[1] === "item" &&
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
  parser.on("closetag", () => {
    path.pop();
  });
  parser.write(xml).close();
  if (!items) return { state: "unavailable" };
  const number = (key: string) =>
    fields[key] === undefined || /^0(?:\.0+)?$/.test(fields[key])
      ? undefined
      : Number(fields[key]);
  const facts = factsSchema.parse({
    name: fields.name,
    designers,
    mechanics,
    categories,
    minPlayers: number("minplayers"),
    maxPlayers: number("maxplayers"),
    minMinutes: number("minplaytime"),
    maxMinutes: number("maxplaytime"),
    year: number("yearpublished"),
    age: number("minage"),
    rating: number("rating"),
    weight: number("weight"),
  });
  return {
    state: "ready",
    facts,
    ranks: [...ranks].map(([category, rank]) => ({ category, rank })),
  };
}

const limit = 1_048_576;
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

export async function lookup(
  id: number,
  access: Access,
  transport: typeof fetch,
  now = Date.now(),
): Promise<Result> {
  if (!allowed(access)) return { state: "disabled" };
  if (!validId(id)) return { state: "unavailable" };
  let res: Response;
  try {
    res = await transport(
      "https://boardgamegeek.com/xmlapi2/thing?id=" + id + "&stats=1",
      {
        method: "GET",
        redirect: "error",
        credentials: "omit",
        cache: "no-store",
        signal: AbortSignal.timeout(10000),
        headers: {
          Accept: "application/xml",
          Authorization: "Bearer " + access.token,
        },
      },
    );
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
    return parse(await read(res), id);
  } catch {
    return { state: "invalid" };
  } finally {
    if (!res.bodyUsed) await res.body?.cancel().catch(() => {});
  }
}
