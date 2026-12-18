import { z } from "zod";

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
};
export type CatalogStatus = { enabled: boolean; records: CatalogRecord[] };
