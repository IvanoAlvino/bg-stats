import { z } from "zod";
import { dimensions, filtersSchema } from "./workspace.ts";
import { comparisons } from "./layout.ts";

export const formats = [
  "Report",
  "Wrapped",
  "Poster",
  "Collage",
  "Yearbook",
] as const;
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
export const optionsSchema = z.strictObject({
  format: z.enum(formats),
  comparison: z.enum(comparisons),
  theme: z.enum(themes),
  sections: z
    .array(z.enum(sections))
    .min(1)
    .max(sections.length)
    .refine((v) => new Set(v).size === v.length),
});
export type Options = z.infer<typeof optionsSchema>;
export const initialOptions: Options = {
  format: "Report",
  comparison: "Last year",
  theme: "Midnight",
  sections: [...sections],
};
export const annual = (format: Options["format"]) =>
  format === "Wrapped" || format === "Yearbook";
const template = z
  .strictObject({
    version: z.literal(1),
    name: z
      .string()
      .trim()
      .min(1)
      .max(56)
      .regex(/^[^\x00-\x1f]+$/),
    options: optionsSchema,
    filters: filtersSchema,
  })
  .refine((t) => !annual(t.options.format) || /^\d{4}$/.test(t.filters.period));
export const templatesSchema = z
  .array(template)
  .max(30)
  .refine(
    (rows) =>
      new Set(rows.map((t) => t.name.toLowerCase())).size === rows.length,
  );
export const storedTemplates = templatesSchema.refine((rows) =>
  rows.every((t) =>
    dimensions.every((k) =>
      t.filters[k].every((id) => !id.startsWith("local:")),
    ),
  ),
);
export type Template = z.infer<typeof template>;
export type ReportState = { revision: number; templates: Template[] };
export type Privacy = {
  names: boolean;
  locations: boolean;
  hideGames: boolean;
};
export const defaultsPrivacy: Privacy = {
  names: false,
  locations: false,
  hideGames: false,
};

export type Section = (typeof sections)[number];
