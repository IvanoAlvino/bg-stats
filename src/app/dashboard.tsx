"use client";
import { useState, useEffect, useMemo } from "react";

import {
  ChartNoAxesCombined,
  LayoutDashboard,
  Trophy,
  NotepadText,
  LibraryBig,
  Compass,
  History,
  UsersRound,
  Settings2,
  Dices,
  CalendarDays,
  ChevronDown,
  ArrowRight,
  Upload,
  Sun,
  Moon,
  PanelLeft,
  X,
  SlidersHorizontal,
  Search,
  ArrowLeft,
} from "lucide-react";
import type { Correction } from "@/domain/sessions";
import { useGoals } from "./goals/use-goals";
import type { GoalState } from "@/domain/goals";
import { annual, type ReportState } from "@/domain/templates";
import { demo } from "@/domain/sample";
import { type Library, type Game, type Player } from "@/domain/preview";
import {
  catalog,
  chips,
  dayInZone,
  dateBounds,
  emptyFilters,
  keyFor,
  matchesPlay,
  playDay,
  timestamp,
  type Preferences,
  type Dimension,
  type Filters,
} from "@/domain/workspace";
import { Explorer, PlayPopup } from "./explorer";
import type { ExplorerProps } from "./explorer/shared";
import { useNavigation, sections, type Page } from "./use-navigation";
import { Crumbs } from "./ui";
import { SearchDialog, SettingsDialog } from "./workspace-dialogs";
import { FilterDialog, periodOptions } from "./filter-dialog";
import { ImportDialog } from "./import-dialog";
import type { LastImport } from "@/domain/import";
import { Board } from "./board";
import { Covers } from "./art";
import { initialDashboard, type Snapshot } from "@/domain/layout";
// Main pages answer questions about the library. Utility pages produce
// output or change settings, so they sit apart at the bottom.
const pages = [
  ["Home", LayoutDashboard],
  ["Plays", History],
  ["Games", LibraryBig],
  ["Players", UsersRound],
  ["Insights", ChartNoAxesCombined],
  ["Goals", Trophy],
  ["Discover", Compass],
] as const;
const pageNotes: Partial<Record<Page, string>> = {
  Plays: "Every recorded play, by list, calendar, game night or location.",
  Games: "Your library, how much you use it and what it cost.",
  Players: "Everyone you play with, their ratings and regular groups.",
  Insights:
    "Win rates, rivalries, scores and results across games and players.",
  Goals: "Challenges, achievements and streaks.",
  Discover: "What to play next and what to buy.",
};
export default function Dashboard({
  initialBoard,
  initialReports,
  initialGoals,
  initialPrefs,
  initialNow,
  connected,
  saved,
}: {
  saved: { library: Library; info: LastImport } | null;
  initialGoals: GoalState | null;
  initialReports: ReportState | null;
  initialBoard: Snapshot | null;
  initialPrefs: Preferences;
  initialNow: number;
  connected: boolean;
}) {
  const [localCorrections, setLocalCorrections] = useState<Correction[]>([]);
  const [reports, setReports] = useState(initialReports);
  const [demoReports, setDemoReports] = useState<ReportState>({
    revision: 0,
    templates: [],
  });
  const [previewReports, setPreviewReports] = useState<ReportState>({
    revision: 0,
    templates: [],
  });
  const [temp, setTemp] = useState<Library>();
  const library = temp ?? saved?.library ?? demo;
  const [modal, setModal] = useState<"open" | "details">();
  const { view, update, navigate, reset, open, inspect } = useNavigation(
    library.sample,
  );
  const { page, filters, target } = view;
  const [prefs, setPrefs] = useState(initialPrefs);
  const { collapsed } = prefs;
  const light = prefs.theme === "light";
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [board, setBoard] = useState(initialBoard);
  const [previewBoard, setPreviewBoard] = useState(initialDashboard);

  const [localStars, setLocalStars] = useState<string[]>([]);
  const [panel, setPanel] = useState<
    "search" | "settings" | "filters" | "custom"
  >();
  const close = () => setPanel(undefined);
  useEffect(() => {
    if (!target) return;
    const escape = (event: KeyboardEvent) => {
      if (
        event.key === "Escape" &&
        !document.querySelector("dialog[open]") &&
        !(
          event.target instanceof HTMLInputElement ||
          event.target instanceof HTMLSelectElement
        )
      )
        history.back();
    };
    window.addEventListener("keydown", escape);
    return () => window.removeEventListener("keydown", escape);
  }, [target]);
  const [now, setNow] = useState(initialNow);
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 60000);
    const shortcut = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        if (!document.querySelector("dialog[open]")) setPanel("search");
      }
    };
    window.addEventListener("keydown", shortcut);
    return () => {
      clearInterval(timer);
      window.removeEventListener("keydown", shortcut);
    };
  }, []);
  const today = dayInZone(new Date(now), prefs);
  const items = useMemo(() => catalog(library), [library]);
  const all = useMemo(
    () =>
      [...library.plays, ...(library.ignored ?? [])]
        .map((p, i) => ({
          ...p,
          uuid: p.uuid ?? "local-" + i,
          originalDate: p.date,
          date: playDay(p.date, prefs),
        }))
        .sort((a, b) => b.date.localeCompare(a.date)),
    [library, prefs.timeZone],
  );
  const goals = useGoals(
    initialGoals,
    library,
    all,
    today,
    temp ? undefined : saved?.info.revision,
  );
  const years = [
    ...new Set([
      ...all.map((p) => p.date.slice(0, 4)),
      ...(library.games ?? []).flatMap(
        (g) =>
          g.copies?.flatMap((c) =>
            c.acquired ? [c.acquired.slice(0, 4)] : [],
          ) ?? [],
      ),
    ]),
  ]
    .sort()
    .reverse();
  const bounds = dateBounds(filters, today, prefs.weekStart);
  const activePlays = all.filter((p) => !p.ignored);
  const plays = activePlays.filter(
    (p) =>
      (!view.drill || view.drill.ids.has(p.uuid)) &&
      matchesPlay(p, filters, bounds),
  );
  const active = chips(filters, items, prefs);
  function choose(kind: Dimension, item: Player) {
    close();
    open({ kind, item });
  }
  function apply(next: Filters) {
    update({
      filters: next,
      reportPage: 0,
      ...(view.report &&
      annual(view.report.format) &&
      !/^\d{4}$/.test(next.period)
        ? { report: { ...view.report, format: "Report" as const } }
        : {}),
      query: "",
      drill: undefined,
      picked: undefined,
      activityDate: undefined,
      sessionPlay: undefined,
      acquisitionPeriod: undefined,
      moneyGroup: undefined,
    });
  }
  const stars = temp ? localStars : prefs.favorites;
  async function favorite(game: Game) {
    const id = keyFor(game);
    const next = stars.includes(id)
      ? stars.filter((v) => v !== id)
      : [...stars, id];
    if (temp) setLocalStars(next);
    else if (!(await save({ favorites: next })))
      setError(
        "Couldn’t update favorites. Check your connection or the 1,500 favorite limit.",
      );
  }
  async function save(patch: Partial<Preferences>) {
    setSaving(true);
    setError("");
    try {
      const res = await fetch("/api/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      });
      if (!res.ok) return false;
      setPrefs(await res.json());
      if (patch.timeZone !== undefined || patch.weekStart !== undefined)
        update({});
      return true;
    } catch {
      return false;
    } finally {
      setSaving(false);
    }
  }
  async function toggle(patch: Partial<Preferences>) {
    if (!(await save(patch))) {
      setPrefs({ ...prefs, ...patch });
      setError(
        "Changed for this session only. Check the database connection and try again.",
      );
    }
  }
  const editor = { prefs, save, saving, close };
  const explorerProps: ExplorerProps = {
    goals: goals,
    reports: temp ? previewReports : library.sample ? demoReports : reports,
    storeReports: temp
      ? setPreviewReports
      : library.sample
        ? setDemoReports
        : setReports,
    localCorrections: localCorrections,
    setLocalCorrections: setLocalCorrections,
    showSession: (sessionPlay) =>
      navigate("Plays", undefined, "All", undefined, emptyFilters(), {
        sessionPlay,
      }),
    today: today,
    inspect: inspect,
    analyze: (item) =>
      navigate("Insights", undefined, "All", undefined, filters, item),
    view: view,
    update: update,
    open: open,
    library: library,
    all: all,
    plays: plays,
    bounds: bounds,
    prefs: prefs,
    favorite: favorite,
    stars: stars,
    saving: saving,
    revision: temp ? undefined : saved?.info.revision,
  };
  return (
    <Covers.Provider value={prefs.covers}>
      <div
        className={`shell ${light ? "light" : ""} ${collapsed ? "compact" : ""}`}
      >
        <aside>
          <div className="brand">
            <div>
              <Dices size={26} />
            </div>
            <b>BG Stats</b>
          </div>
          <nav>
            {pages.map(([name, Icon]) => (
              <button
                key={name}
                title={name}
                aria-current={page === name ? "page" : undefined}
                onClick={() => navigate(name)}
              >
                <Icon />
                <span>{name}</span>
              </button>
            ))}
          </nav>
          <div className="bottom">
            <button
              title="Reports"
              aria-current={page === "Reports" ? "page" : undefined}
              onClick={() => navigate("Reports")}
            >
              <NotepadText />
              <span>Reports</span>
            </button>
            <button
              title="Settings"
              disabled={saving}
              onClick={() => setPanel("settings")}
            >
              <Settings2 />
              <span>Settings</span>
            </button>
            <button
              className="profile"
              title="My profile"
              disabled={!library.me}
              onClick={() => library.me && choose("players", library.me)}
            >
              <i>{library.me?.name.slice(0, 1).toUpperCase() || "?"}</i>
              <span className="min-w-0">
                <strong className="truncate block">
                  {library.me?.name || "Guest"}
                </strong>
                <small>
                  {library.sample
                    ? "Sample data"
                    : temp
                      ? "Local preview"
                      : "My library"}
                </small>
              </span>
            </button>
          </div>
        </aside>
        <main>
          <div className="topline">
            <button
              aria-label="Toggle sidebar"
              className="toggle"
              disabled={saving}
              onClick={() => toggle({ collapsed: !collapsed })}
            >
              <PanelLeft size={19} />
            </button>
            <Crumbs
              items={[
                { label: page, go: () => navigate(page) },
                ...(target
                  ? [
                      {
                        label:
                          target.kind === "play"
                            ? "Play details"
                            : target.item.name,
                      },
                    ]
                  : []),
                ...(target?.kind !== "play" &&
                (target || sections[page]) &&
                view.section
                  ? [{ label: view.section }]
                  : []),
              ]}
            />
            <button
              className="global-search ml-auto"
              aria-label="Search library"
              aria-keyshortcuts="Control+k Meta+k"
              onClick={() => setPanel("search")}
            >
              <Search size={16} />
              <span>Search library</span>
              <kbd>Ctrl K</kbd>
            </button>
            <button
              className="icon"
              aria-label="Toggle theme"
              disabled={saving}
              onClick={() => toggle({ theme: light ? "dark" : "light" })}
            >
              {light ? <Moon /> : <Sun />}
            </button>
            <button className="primary" onClick={() => setModal("open")}>
              <Upload size={16} />
              Open backup
            </button>
          </div>
          <div className="content">
            {error && <p role="alert">{error}</p>}
            <header>
              <div>
                {(target || view.drill) && (
                  <button className="link" onClick={() => history.back()}>
                    <ArrowLeft /> Back
                  </button>
                )}
                <h1 tabIndex={-1}>
                  {target
                    ? target.kind === "play"
                      ? "Play details"
                      : target.item.name
                    : page}
                </h1>
                <p>
                  {target
                    ? target.kind === "play"
                      ? null
                      : "Filtered history · " + filters.period
                    : page === "Home"
                      ? library.sample
                        ? "Sample data · Open a backup to explore your own plays."
                        : temp
                          ? "Browser only · Your saved library is unchanged."
                          : saved && (
                              <button
                                className="link"
                                onClick={() => setModal("details")}
                              >
                                Last import ·{" "}
                                {timestamp(saved.info.importedAt, prefs)}
                              </button>
                            )
                      : (pageNotes[page] ?? null)}
                </p>
              </div>
              {page !== "Goals" && target?.kind !== "play" && (
                <div className="flex items-center gap-2">
                  <label className="period">
                    <CalendarDays size={17} />
                    <select
                      aria-label="Period"
                      value={filters.period}
                      onChange={(e) => {
                        const period = e.target.value;
                        if (period === "Custom") setPanel("custom");
                        else apply({ ...filters, period });
                      }}
                    >
                      {(page === "Reports" &&
                      view.report &&
                      annual(view.report.format)
                        ? periodOptions(years, filters.period).filter((y) =>
                            /^\d{4}$/.test(y),
                          )
                        : periodOptions(years, filters.period)
                      ).map((y) => (
                        <option key={y}>{y}</option>
                      ))}
                    </select>
                    <ChevronDown size={16} />
                  </label>
                  <button
                    className="filter-button"
                    onClick={() => setPanel("filters")}
                  >
                    <SlidersHorizontal size={16} />
                    Filters
                  </button>
                </div>
              )}
            </header>
            {view.drill && (
              <div className="chips active-filters">
                <button onClick={() => update({ drill: undefined })}>
                  {view.drill.from && view.drill.from + ": "}
                  {view.drill.title} · {view.drill.ids.size}{" "}
                  {view.drill.ids.size === 1 ? "play" : "plays"} <X size={14} />
                </button>
              </div>
            )}
            {page !== "Goals" && target?.kind !== "play" && !!active.length && (
              <div className="chips active-filters">
                {page === "Reports" ? (
                  <small>
                    {active.length} active{" "}
                    {active.length === 1 ? "filter" : "filters"}
                  </small>
                ) : (
                  active.map(({ label, clear }, i) => (
                    <button
                      key={i}
                      aria-label={"Remove " + label}
                      onClick={() => apply({ ...filters, ...clear })}
                    >
                      {label}
                      <X size={14} />
                    </button>
                  ))
                )}
                <button className="link" onClick={() => apply(emptyFilters())}>
                  Clear all
                </button>
              </div>
            )}
            {page !== "Home" ? (
              <Explorer {...explorerProps} />
            ) : !library.plays.length ? (
              <article>
                <h2>No active plays</h2>
                <p>Your library is saved. Open another backup to replace it.</p>
                <button className="link mt-4" onClick={() => setModal("open")}>
                  Open backup <ArrowRight />
                </button>
              </article>
            ) : (
              <Board
                goals={goals}
                showGoals={(goalId) =>
                  navigate("Goals", undefined, "All", undefined, filters, {
                    goalId,
                  })
                }
                state={temp ? previewBoard : board}
                commit={temp ? setPreviewBoard : setBoard}
                scope={temp ? "local" : library.sample ? "sample" : "saved"}
                library={library}
                all={activePlays}
                filters={filters}
                items={items}
                prefs={prefs}
                years={years}
                today={today}
                open={open}
                inspect={(title, rows, selection) => {
                  // The plays of the full selection need no list of
                  // picked plays: the filters show them.
                  const b = dateBounds(selection, today, prefs.weekStart);
                  const n = activePlays.filter((p) =>
                    matchesPlay(p, selection, b),
                  ).length;
                  if (rows.length === n)
                    navigate("Plays", undefined, "All", undefined, selection);
                  else inspect(title, rows, selection, "Home");
                }}
                show={(page, selection, extra, tab) =>
                  navigate(page, undefined, tab, undefined, selection, extra)
                }
                collection={(selection) =>
                  navigate("Games", undefined, "All", undefined, selection, {
                    section: "Utilization",
                  })
                }
                insights={(selection) =>
                  navigate("Insights", undefined, "All", undefined, selection, {
                    section: "Win rates",
                  })
                }
                clear={() => apply(emptyFilters())}
              />
            )}
            <footer>
              {temp ? (
                <>
                  <span>Browser only · Reloading clears this preview.</span>
                  <button
                    className="link"
                    onClick={() => {
                      setLocalCorrections([]);
                      setTemp(undefined);
                      setLocalStars([]);
                      reset(!saved);
                    }}
                  >
                    Close preview
                  </button>
                </>
              ) : saved ? (
                <button className="link" onClick={() => setModal("details")}>
                  Import summary and data quality
                </button>
              ) : (
                "Sample data · Open your BG Stats JSON to import your library."
              )}
            </footer>
          </div>
        </main>
        {view.popup && <PlayPopup {...explorerProps} play={view.popup} />}
        {modal && (
          <ImportDialog
            prefs={prefs}
            details={modal === "details"}
            info={saved?.info ?? null}
            onClose={() => setModal(undefined)}
            onLocal={(lib) => {
              setLocalCorrections([]);
              goals.resetPreview();
              setPreviewReports({ revision: 0, templates: [] });
              setTemp(lib);
              setPreviewBoard(initialDashboard());
              setLocalStars([]);
              reset(false);
              setModal(undefined);
            }}
          />
        )}
        {panel === "settings" && (
          <SettingsDialog {...editor} connected={connected} />
        )}
        {panel === "search" && (
          <SearchDialog items={items} choose={choose} close={close} />
        )}
        {(panel === "filters" || panel === "custom") && (
          <FilterDialog
            {...editor}
            items={items}
            years={years}
            plays={activePlays}
            today={today}
            scope={temp ? "local" : library.sample ? "sample" : "saved"}
            initial={
              panel === "custom"
                ? {
                    ...filters,
                    period: "Custom",
                    start:
                      filters.start ||
                      bounds.start ||
                      all.at(-1)?.date ||
                      today,
                    end: filters.end || bounds.end || all[0]?.date || today,
                  }
                : filters
            }
            apply={apply}
          />
        )}
      </div>
    </Covers.Provider>
  );
}
