import type {
  Options,
  Section as ReportSection,
} from "@/domain/report-options";
import type { Choices } from "@/domain/discovery";
import type { Usage } from "@/domain/collection";
import { useEffect, useRef, useState } from "react";
import type { Play, Player } from "@/domain/preview";
import type { LibraryTab } from "@/domain/explorer";
import {
  emptyFilters,
  filtersSchema,
  keyFor,
  type Dimension,
  type Filters,
} from "@/domain/workspace";
import type { Selection } from "@/domain/overview";
import { listOf, storedSort } from "./sort-memory";

export type Page =
  | "Home"
  | "Plays"
  | "Games"
  | "Players"
  | "Locations"
  | "Insights"
  | "Discover"
  | "Reports";
// One list of tabs for each page. Pages without an entry have no tabs.
export const sections: Partial<Record<Page, readonly string[]>> = {
  Plays: ["History", "Sessions"],
  Games: ["Library", "Library statistics", "Cost statistics"],
  Players: ["Directory", "Rankings", "Groups"],
  Insights: ["Overview", "Head-to-head", "Co-op", "Conditions"],
  Discover: ["Play", "Buy", "Designers"],
};
export const profileSections: Record<Dimension, readonly string[]> = {
  games: ["Overview", "Plays"],
  players: ["Overview", "Games", "Opponents", "Plays"],
  locations: ["Overview", "Plays"],
};
// List settings that differ between tabs. Switching a tab resets them, so a
// sort or layout from one list never leaks into another.
export function enter(page: Page, section?: string): Partial<View> {
  const first = section ?? sections[page]?.[0] ?? "Overview";
  const list =
    page === "Games" && first === "Library"
      ? { mode: "Grid", sort: "Title" }
      : page === "Plays" && first === "History"
        ? { mode: "Timeline", sort: "Newest" }
        : { mode: "Table", sort: "Most plays" };
  // The order that the user selected last for this list wins.
  const sort = storedSort(listOf(page, first)) ?? list.sort;
  return {
    ...list,
    sort,
    section: first,
    status: "Active",
    query: "",
    index: 0,
    drill: undefined,
    sessionPlay: undefined,
    picked: undefined,
    scorePlayers: undefined,
    scoreBoard: undefined,
    scoreVariant: undefined,
    scoreExpansion: undefined,
    collectionSort: undefined,
    copyGroup: undefined,
    acquisitionPeriod: undefined,
    usage: undefined,
    kind: "",
    rating: "",
  };
}
export type Target =
  | { kind: Dimension; item: Player; copy?: string }
  | { kind: "play"; play: Play };
// A list of plays picked from another page, e.g. the plays behind a card on
// Home. It is not a filter: clearing it shows all plays in the filters.
export type Drill = {
  title: string;
  ids: Set<string>;
  filters: Filters;
  from?: string;
};
export type View = {
  drill?: Drill;
  target?: Target;
  /** A play shown in a pop-up over the current page. */
  popup?: Play;
  tab: LibraryTab;
  mode: string;
  sort: string;
  section: string;
  report?: Options;
  reportPage?: number;
  reportTable?: ReportSection;
  sessionPlay?: string;
  subset?: boolean;
  discovery?: Choices;
  picked?: number;
  weighted?: boolean;

  /** Library refinement by use, e.g. "Never played". */
  usage?: Usage;
  inactiveDays?: number;
  maxUses?: number;
  copyGroup?: string;
  acquisitionPeriod?: string;
  granularity?: "Year" | "Month";
  collectionSort?: string;
  analysisGame?: number;
  focusPlayer?: number;
  opponent?: number;
  minimum?: number;
  /** Scores filters: number of players, board, variant, expansion key. */
  scorePlayers?: number;
  scoreBoard?: string;
  scoreVariant?: string;
  scoreExpansion?: string;
  breakdown?: string;
  overall?: boolean;
  ratingPlayer?: number;
  trendPlayer?: number;
  /** The period and the games of the Overview tab of Insights. */
  overview?: Selection;
  expandedCopy?: string;
  columns: string[];
  status: string;
  role: string;
  expansion: string;
  notes: boolean;
  /** Library refinement: "", "Rated" or "Unrated". */
  rating: string;
  /** Library refinement: "", "Base games", "Expansions" or "Cooperative". */
  kind: string;
  page: Page;
  filters: Filters;
  query: string;
  index: number;
};
const start = (sample: boolean): View => ({
  page: "Home",
  filters: emptyFilters(sample ? "2025" : "All time"),
  tab: "All",
  mode: "Grid",
  sort: "Title",
  section: "Overview",
  columns: ["Year", "Players", "Time", "Plays", "Last played", "Ownership"],
  status: "Active",
  role: "",
  expansion: "",
  notes: false,
  rating: "",
  kind: "",
  query: "",
  index: 0,
});

// The view of the tab, kept in session storage so that a reload shows the
// same page. It holds keys, not records: `find` gets the record again.
export type Memory = {
  /** Identifies the library. A view of a different library is not used. */
  stamp: string;
  find: (kind: Dimension, key: string) => Player | undefined;
};
const store = "bg-stats:view:1";
type Kept = {
  stamp: string;
  view: Partial<View>;
  target?: { kind: Dimension; key: string; copy?: string };
  scroll: number;
};
function keep(stamp: string, view: View) {
  // A pop-up and a list of picked plays hold records. They do not stay.
  const { target, popup: _popup, drill: _drill, ...rest } = view;
  const kept: Kept = {
    stamp,
    view: rest,
    target:
      target && target.kind !== "play"
        ? { kind: target.kind, key: keyFor(target.item), copy: target.copy }
        : undefined,
    scroll: window.scrollY,
  };
  try {
    window.sessionStorage.setItem(store, JSON.stringify(kept));
  } catch {
    // Storage can be off or full. The view then does not survive a reload.
  }
}
function recall(memory: Memory, sample: boolean) {
  try {
    const kept: Kept = JSON.parse(
      window.sessionStorage.getItem(store) ?? "null",
    );
    if (!kept || kept.stamp !== memory.stamp || !kept.view?.page) return;
    const filters = filtersSchema.safeParse(kept.view.filters);
    const base = { ...start(sample), ...kept.view };
    if (!filters.success) base.filters = start(sample).filters;
    if (!kept.target) return { view: base as View, scroll: kept.scroll };
    const item = memory.find(kept.target.kind, kept.target.key);
    // The record is gone: show the list of the page.
    if (!item)
      return {
        view: { ...base, ...enter(base.page), expandedCopy: undefined } as View,
        scroll: 0,
      };
    return {
      view: {
        ...base,
        target: { kind: kept.target.kind, item, copy: kept.target.copy },
      } as View,
      scroll: kept.scroll,
    };
  } catch {
    return;
  }
}

// Only an opaque index enters browser history. In particular a browser-only
// preview must never put search terms or record identifiers in the URL.
export function useNavigation(sample: boolean, memory?: Memory) {
  const [view, setView] = useState(() => start(sample));
  /** True when a reload restored the view of the tab. */
  const resumed = useRef(false);
  // The restored view, until it shows. Before that, nothing goes to storage:
  // the start view must not replace the kept view.
  const pending = useRef<View>(undefined);
  const stamp = memory?.stamp;
  const views = useRef(new Map<number, { view: View; scroll: number }>());
  const current = useRef(0);
  const sequence = useRef(0);
  useEffect(() => {
    const previous = history.scrollRestoration;
    history.scrollRestoration = "manual";
    // The address can be "/?fresh" (see public/sw.js). Remove the query.
    history.replaceState({ bgView: current.current }, "", "/");
    const back = (event: PopStateEvent) => {
      const key = event.state?.bgView;
      const record = views.current.get(key);
      if (!record) return;
      current.current = key;
      setView(record.view);
      requestAnimationFrame(() => window.scrollTo(0, record.scroll));
    };
    window.addEventListener("popstate", back);
    const kept = memory && recall(memory, sample);
    if (kept) {
      resumed.current = true;
      pending.current = kept.view;
      setView(kept.view);
      requestAnimationFrame(() => window.scrollTo(0, kept.scroll));
    }
    return () => {
      window.removeEventListener("popstate", back);
      history.scrollRestoration = previous;
    };
  }, []);
  useEffect(() => {
    const remember = () =>
      views.current.set(current.current, { view, scroll: window.scrollY });
    remember();
    // The scroll position goes to storage when the page goes away.
    const leave = () => stamp !== undefined && keep(stamp, view);
    if (pending.current === view) pending.current = undefined;
    if (!pending.current) leave();
    window.addEventListener("scroll", remember);
    window.addEventListener("pagehide", leave);
    return () => {
      window.removeEventListener("scroll", remember);
      window.removeEventListener("pagehide", leave);
    };
  }, [view, stamp]);

  function navigate(
    page: Page,
    target?: Target,
    tab: LibraryTab = "All",
    drill?: Drill,
    filters = view.filters,
    analysis?: Partial<View>,
  ) {
    const section =
      analysis?.section ??
      (target
        ? "Overview"
        : analysis?.sessionPlay
          ? "Sessions"
          : analysis?.focusPlayer !== undefined
            ? "Head-to-head"
            : undefined);
    const next: View = {
      ...start(sample),
      ...enter(page, section),
      ...analysis,
      ...(section ? { section } : {}),
      // The Overview selection stays when the user leaves and comes back.
      overview: view.overview,
      page,
      target,
      expandedCopy: target?.kind === "games" ? target.copy : undefined,
      tab,
      drill,
      filters: drill?.filters ?? filters,
    };

    current.current = ++sequence.current;
    history.pushState({ bgView: current.current }, "");
    setView(next);
    requestAnimationFrame(() =>
      document.querySelector("h1")?.focus({ preventScroll: true }),
    );
    window.scrollTo(0, 0);
  }
  function reset(sample: boolean) {
    views.current.clear();
    setView(start(sample));
    window.scrollTo(0, 0);
  }
  function update(patch: Partial<View>) {
    setView((v) => ({ ...v, index: 0, ...patch }));
  }
  // Entity pages belong to the list they come from, so the sidebar keeps
  // showing where the user is.
  function open(target: Target, filters?: Filters, section?: string) {
    // A play opens in a pop-up over the current page. Back closes it.
    if (target.kind === "play") {
      current.current = ++sequence.current;
      history.pushState({ bgView: current.current }, "");
      setView((v) => ({ ...v, popup: target.play }));
      return;
    }
    navigate(
      target.kind === "games"
        ? "Games"
        : target.kind === "players"
          ? "Players"
          : "Locations",
      target,
      "All",
      undefined,
      filters,
      section ? { section } : undefined,
    );
  }
  function inspect(
    title: string,
    rows: Play[],
    filters: Filters,
    from?: string,
  ) {
    navigate("Plays", undefined, "All", {
      title,
      ids: new Set(rows.map((p) => p.uuid!)),
      filters,
      from,
    });
  }
  return { view, update, navigate, reset, open, inspect, resumed };
}
