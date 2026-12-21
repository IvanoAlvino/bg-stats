import { z } from "zod";

export const formats = ["Wrapped", "Poster", "Data"] as const;
export const sections = [
  "Summary",
  "Monthly",
  "Games",
  "Players",
  "Groups",
  "Collection",
  "Play log",
] as const;
export const themes = ["Midnight", "Paper", "Forest"] as const;
/** A calendar year, or all the plays. Wrapped is always one year. */
export const spans = ["Year", "All"] as const;
export const optionsSchema = z.strictObject({
  format: z.enum(formats),
  theme: z.enum(themes),
  span: z.enum(spans),
  /** The year of the "Year" span. Empty means the last year with plays. */
  year: z.string().regex(/^(\d{4})?$/),
  /**
   * For a report that goes to other people: player aliases, no locations
   * and no player pictures.
   */
  shareSafe: z.boolean(),
});
export type Options = z.infer<typeof optionsSchema>;
export const initialOptions: Options = {
  format: "Wrapped",
  theme: "Midnight",
  span: "Year",
  year: "",
  shareSafe: false,
};
/** The stored options, or the initial options for values of an old version. */
export function readOptions(value: unknown): Options {
  const parsed = optionsSchema.safeParse(value);
  return parsed.success ? parsed.data : initialOptions;
}
export type Section = (typeof sections)[number];
