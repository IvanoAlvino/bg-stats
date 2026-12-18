import { z } from "zod";
import type { Community, RankStatus } from "./rankings.ts";

const positive = z.int32().positive();
const names = z.array(z.string().trim().min(1).max(512)).max(256);
export const factsSchema = z
  .strictObject({
    name: z.string().trim().min(1).max(512),
    designers: names,
    mechanics: names,
    categories: names,
    year: positive.optional(),
    age: positive.optional(),
    minPlayers: positive.optional(),
    maxPlayers: positive.optional(),
    minMinutes: positive.optional(),
    maxMinutes: positive.optional(),
    weight: z.number().positive().max(5).optional(),
    rating: z.number().positive().max(10).optional(),
  })
  .refine(
    (f) =>
      (!f.minPlayers || !f.maxPlayers || f.minPlayers <= f.maxPlayers) &&
      (!f.minMinutes || !f.maxMinutes || f.minMinutes <= f.maxMinutes),
  );
export type Facts = z.infer<typeof factsSchema>;
export function validId(id: unknown): id is number {
  return (
    typeof id === "number" && Number.isInteger(id) && id > 0 && id <= 2147483647
  );
}
export type CatalogRecord = {
  uuid: string;
  id: number | null;
  manual: boolean;
  state: string;
  facts?: Facts;
  observedAt?: string;
  ranks?: { category: string; rank: number; observedAt: string }[];
  // From the uploaded BGG rank data dump. Independent of live access.
  community?: Community;
};
export type CatalogStatus = {
  enabled: boolean;
  records: CatalogRecord[];
  rankFile?: RankStatus;
};

// Covers come from the backup's own BGG image links. The browser loads them
// directly, so accept only HTTPS links to BGG's image host and drop the rest.
export const coverHost = "cf.geekdo-images.com";
export function coverUrl(value: unknown) {
  if (typeof value !== "string" || value.length > 2048) return undefined;
  try {
    const url = new URL(value.trim());
    return url.protocol === "https:" &&
      url.hostname === coverHost &&
      !url.username &&
      !url.password &&
      !url.port
      ? url.href
      : undefined;
  } catch {
    return undefined;
  }
}
