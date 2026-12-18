import { z } from "zod";
import { filtersSchema, dimensions, type Filters } from "./workspace.ts";

export const metrics = {
  plays: "Total plays",
  games: "Games played",
  minutes: "Playtime",
  winRate: "My win rate",
  hIndex: "H-index",
  first: "New games",
  mean: "Mean duration",
  days: "Active days",
  players: "Players",
  expansions: "Expansion uses",
};
export const titles = {
  ...metrics,
  trend: "Activity",
  top: "Most played",
  calendar: "Activity calendar",
  people: "Frequent players",
  usage: "Collection utilization",
  strip: "Recently played",
  highlights: "My highlights",
  recent: "Recent plays",
  places: "Frequent locations",
  goals: "Challenge pace",
  today: "On this day",
};
export type Metric = keyof typeof metrics;
export type Kind = keyof typeof titles;
export const categories: Record<string, Kind[]> = {
  "Key figures": [
    "plays",
    "games",
    "minutes",
    "days",
    "mean",
    "players",
    "expansions",
    "hIndex",
  ],
  Personal: ["winRate", "first", "highlights", "goals"],
  Activity: ["trend", "calendar", "recent", "today", "places", "people"],
  Library: ["top", "usage", "strip"],
};
export const sizes = ["desktop", "tablet", "phone"] as const;
export type Size = (typeof sizes)[number];
export const columns = { desktop: 12, tablet: 6, phone: 1 };
export const comparisons = ["Off", "Previous period", "Last year"] as const;
export type Compare = (typeof comparisons)[number];
const spans: Record<string, [string, string]> = {
  Today: ["Yesterday", "Same day last year"],
  "This week": ["Previous week", "Same week last year"],
  "This month": ["Previous month", "Same month last year"],
  "Previous month": ["Previous month", "Same month last year"],
  "This quarter": ["Previous quarter", "Same quarter last year"],
};
const yearly = (period: string) =>
  period === "This year" ||
  period === "Previous year" ||
  /^\d{4}$/.test(period);
// Labels follow the period filter. For a year both comparisons give the same dates.
export function compareLabel(period: string, compare: Compare) {
  if (compare === "Off") return "Off";
  if (yearly(period)) return "Previous year";
  const days = /^Last (\d+) days$/.exec(period)?.[1];
  const [before, last] = spans[period] ?? [
    days ? "Previous " + days + " days" : "Period before",
    "Same dates last year",
  ];
  return compare === "Last year" ? last : before;
}
export function compareOptions(period: string): Compare[] {
  return yearly(period) ? ["Off", "Previous period"] : [...comparisons];
}
// "2026-11-01" → "November 2026".
export const monthName = (day: string) =>
  new Date(day.slice(0, 7) + "-15T12:00Z").toLocaleDateString("en-GB", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
// Short names for the two periods of a comparison. Years use the year number.
export function periodNames(
  period: string,
  compare: Compare,
  bounds: { start?: string; end?: string },
  prev?: { start?: string; end?: string },
) {
  if (yearly(period) && bounds.start && prev?.start)
    return { now: bounds.start.slice(0, 4), then: prev.start.slice(0, 4) };
  if (
    (period === "This month" || period === "Previous month") &&
    bounds.start &&
    prev?.start
  )
    return { now: monthName(bounds.start), then: monthName(prev.start) };
  return {
    now: period === "Custom" ? "Selected period" : period,
    then: compareLabel(period, compare),
  };
}
// The period as words inside a sentence: "this month", "in 2025",
// "in the last 30 days", "between 01/03/2025 and 10/03/2025".
export function periodPhrase(
  period: string,
  bounds: { start?: string; end?: string },
  date: (day: string) => string,
) {
  if (period === "All time") return "at least once";
  if (/^\d{4}$/.test(period)) return "in " + period;
  if (period === "Previous year" && bounds.start)
    return "in " + bounds.start.slice(0, 4);
  if (period === "Previous month" && bounds.start)
    return "in " + monthName(bounds.start);
  if (period === "Custom")
    return bounds.start && bounds.end
      ? "between " + date(bounds.start) + " and " + date(bounds.end)
      : bounds.start
        ? "since " + date(bounds.start)
        : bounds.end
          ? "until " + date(bounds.end)
          : "at least once";
  if (period.startsWith("Last ")) return "in the " + period.toLowerCase();
  return period.toLowerCase();
}
// The compared period inside a sentence: "in the previous week",
// "in the same month last year", "in October 2026", "yesterday".
export function inPeriod(name: string) {
  if (name === "Yesterday" || name === "Today") return name.toLowerCase();
  if (/^(Previous|Same|Period|Selected|Last|This) /.test(name + " "))
    return "in the " + name[0].toLowerCase() + name.slice(1);
  return "in " + name;
}
// Cards where a change between two periods is useful to read. While
// Compare is on, the board shows only these cards.
export const comparedKinds: Kind[] = [
  "plays",
  "minutes",
  "days",
  "games",
  "first",
  "winRate",
  "trend",
  "top",
  "usage",
];
// Widget kinds that were removed. Saved layouts drop them on load.
const retired = new Set(["companions"]);
const id = z.string().regex(/^[a-zA-Z0-9_-]{1,48}$/);
const text = z
  .string()
  .trim()
  .max(48)
  .regex(/^[^\x00-\x1f]*$/);
const widgetSchema = z
  .strictObject({
    id,
    kind: z.enum(Object.keys(titles) as [Kind, ...Kind[]]),
    title: text,
    hidden: z.boolean(),
    limit: z.int().min(1).max(12),
    pin: filtersSchema.optional(),
  })
  .refine((w) => w.kind !== "goals" || !w.pin);
const placements = (max: number) =>
  z
    .array(z.strictObject({ id, span: z.int().min(Math.min(3, max)).max(max) }))
    .max(32);
const layoutSchema = z.preprocess(
  (raw): unknown => {
    const l = raw as Record<string, unknown> | null;
    if (!l || typeof l !== "object" || !Array.isArray(l.widgets)) return raw;
    const gone = new Set(
      (l.widgets as { id?: string; kind?: string }[])
        .filter((w) => retired.has(w?.kind ?? ""))
        .map((w) => w.id),
    );
    if (!gone.size) return raw;
    const keep = (rows: unknown) =>
      Array.isArray(rows)
        ? rows.filter((w: { id?: string }) => !gone.has(w?.id))
        : rows;
    const next = {
      ...l,
      widgets: keep(l.widgets),
      desktop: keep(l.desktop),
      tablet: keep(l.tablet),
      phone: keep(l.phone),
    };
    return (next.widgets as { hidden?: boolean }[]).some((w) => !w?.hidden)
      ? next
      : defaultLayout(String(l.id), String(l.name));
  },
  z
    .strictObject({
      id,
      name: text.min(1),
      widgets: z.array(widgetSchema).min(1).max(32),
      desktop: placements(12),
      tablet: placements(6),
      phone: placements(1),
    })
    .refine((l) => {
      const keys = new Set(l.widgets.map((w) => w.id));
      return (
        keys.size === l.widgets.length &&
        l.widgets.some((w) => !w.hidden) &&
        sizes.every((s) => {
          const order = l[s];
          return (
            order.length === keys.size &&
            new Set(order.map((w) => w.id)).size === keys.size &&
            order.every((w) => keys.has(w.id))
          );
        })
      );
    }, "Each layout needs at least one visible widget and a valid order for every size."),
);
export const dashboardSchema = z
  .strictObject({
    version: z.literal(1),
    active: id,
    comparison: z.enum(comparisons),
    layouts: z.array(layoutSchema).min(1).max(12),
  })
  .refine(
    (d) =>
      d.layouts.some((l) => l.id === d.active) &&
      new Set(d.layouts.map((l) => l.id)).size === d.layouts.length &&
      new Set(d.layouts.map((l) => l.name.toLowerCase())).size ===
        d.layouts.length,
    "Use a different name for each layout.",
  );
export const saveDashboardSchema = z
  .strictObject({
    sample: z.boolean(),
    revision: z.int().nonnegative(),
    data: dashboardSchema,
  })
  .refine((v) =>
    v.data.layouts.every((l) =>
      l.widgets.every(
        (w) =>
          !w.pin ||
          dimensions.every((k) =>
            w.pin![k].every((key) => key.startsWith("local:") === v.sample),
          ),
      ),
    ),
  );
export type DashboardData = z.infer<typeof dashboardSchema>;
export type Layout = z.infer<typeof layoutSchema>;
export type Widget = z.infer<typeof widgetSchema>;
export type Snapshot = { revision: number; data: DashboardData };
export const initialKinds: Kind[] = [
  "plays",
  "games",
  "minutes",
  "winRate",
  "hIndex",
  "first",
  "mean",
  "trend",
  "top",
  "calendar",
  "people",
  "usage",
  "strip",
  "goals",
  "highlights",
  "recent",
  "today",
];

export function addWidget(layout: Layout, kind: Kind, id: string): Layout {
  const span =
    kind in metrics
      ? 3
      : kind === "trend"
        ? 8
        : kind === "top"
          ? 4
          : ["calendar", "recent", "strip"].includes(kind)
            ? 12
            : 6;
  const widget = {
    kind,
    id,
    title: "",
    limit: kind === "strip" ? 8 : 5,
    hidden: false,
  };
  return {
    ...layout,
    widgets: [...layout.widgets, widget],
    desktop: [...layout.desktop, { id, span }],
    tablet: [...layout.tablet, { id, span: span === 3 ? 3 : 6 }],
    phone: [...layout.phone, { id, span: 1 }],
  };
}
export function defaultLayout(id = "main", name = "Overview"): Layout {
  return initialKinds.reduce<Layout>((l, k) => addWidget(l, k, k), {
    id,
    name,
    widgets: [],
    desktop: [],
    tablet: [],
    phone: [],
  });
}
export function initialDashboard(): Snapshot {
  return {
    revision: 0,
    data: {
      version: 1,
      active: "main",
      comparison: "Off",
      layouts: [defaultLayout()],
    },
  };
}
export function currentLayout(d: DashboardData) {
  return d.layouts.find((l) => l.id === d.active)!;
}
export function moveWidget(l: Layout, size: Size, from: number, to: number) {
  const rows = [...l[size]];
  if (
    from === to ||
    from < 0 ||
    to < 0 ||
    from >= rows.length ||
    to >= rows.length
  )
    return l;
  rows.splice(to, 0, rows.splice(from, 1)[0]);
  return { ...l, [size]: rows };
}
export function removeWidget(l: Layout, id: string): Layout {
  const keep = (w: { id: string }) => w.id !== id;
  return {
    ...l,
    widgets: l.widgets.filter(keep),
    desktop: l.desktop.filter(keep),
    tablet: l.tablet.filter(keep),
    phone: l.phone.filter(keep),
  };
}
// Only explicitly pinned dimensions replace global selections.
export function effectiveFilters(global: Filters, pin?: Filters): Filters {
  if (!pin) return global;
  const f = { ...global };
  if (pin.period !== "All time")
    Object.assign(f, { period: pin.period, start: pin.start, end: pin.end });
  for (const key of dimensions) if (pin[key].length) f[key] = pin[key];
  if (pin.players.length) f.match = pin.match;
  if (pin.mode !== "Any") f.mode = pin.mode;
  if (pin.minPlayers || pin.maxPlayers)
    Object.assign(f, {
      minPlayers: pin.minPlayers,
      maxPlayers: pin.maxPlayers,
    });
  if (pin.minMinutes || pin.maxMinutes)
    Object.assign(f, {
      minMinutes: pin.minMinutes,
      maxMinutes: pin.maxMinutes,
    });
  return f;
}
