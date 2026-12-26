"use client";
import { useState, useEffect, useMemo, useRef } from "react";

import {
  NotepadText,
  Settings2,
  CalendarDays,
  ChevronDown,
  ArrowRight,
  Upload,
  PanelLeft,
  X,
  SlidersHorizontal,
  Search,
  ArrowLeft,
} from "lucide-react";
import ThemeMenu from "./theme-menu";
import { Logo } from "./logo";
import { Face } from "./avatar";
import type { Correction } from "@/domain/sessions";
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
  periods,
  timestamp,
  isLight,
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
import { rememberPeriod, storedPeriod } from "./period-memory";
import { ImportDialog } from "./import-dialog";
import { pages } from "./pages";
import { MorePanel, TabBar } from "./mobile-nav";
import { ContextPill, ContextSheet } from "./context-sheet";
import { Boundary } from "./ui/boundary";
import type { LastImport } from "@/domain/import";
import { Board } from "./board";
import { Covers } from "./art";
import { ownChange, startOffline, useOffline } from "./offline";
import { OfflineBar } from "./offline-bar";
import type { DataVersion } from "@/server/offline";
import { initialDashboard, type Snapshot } from "@/domain/layout";
// The title in the sticky bar of a phone. The name is the heading below it.
const targetNames = {
  games: "Game",
  players: "Player",
  locations: "Location",
  play: "Play",
};
const pageNotes: Partial<Record<Page, string>> = {
  Plays: "Every recorded play, by list or game night.",
  Games: "Your library, how much you use it and what it cost.",
  Players: "Everyone you play with, their ratings and regular groups.",
  Locations: "Every place you play at, and what you play there.",
  Insights:
    "An overview of your plays, then rivalries, co-op results and playing conditions.",
  Discover: "What to play next and what to buy.",
};
export default function Dashboard({
  initialBoard,
  initialPrefs,
  initialNow,
  connected,
  saved,
  version,
}: {
  version?: DataVersion;
  saved: { library: Library; info: LastImport } | null;
  initialBoard: Snapshot | null;
  initialPrefs: Preferences;
  initialNow: number;
  connected: boolean;
}) {
  const [localCorrections, setLocalCorrections] = useState<Correction[]>([]);
  const [temp, setTemp] = useState<Library>();
  const library = temp ?? saved?.library ?? demo;
  const [modal, setModal] = useState<"open" | "details">();
  // A browser-only preview keeps nothing after a reload, so it has no memory.
  const { view, update, navigate, reset, open, inspect, resumed } =
    useNavigation(
      library.sample,
      temp
        ? undefined
        : {
            stamp: saved ? saved.info.importedAt : "sample",
            find: (kind, key) =>
              catalog(library)[kind].find((item) => keyFor(item) === key),
          },
    );
  const { page, filters, target } = view;
  const [prefs, setPrefs] = useState(initialPrefs);
  const { collapsed } = prefs;
  const [saving, setSaving] = useState(false);
  const { offline } = useOffline();
  // Offline, the library is read-only.
  const locked = saving || offline;
  useEffect(() => startOffline(version), []);
  // The status bar of the installed app has the color of the page.
  useEffect(() => {
    const shell = document.querySelector(".shell");
    const color = shell && getComputedStyle(shell).getPropertyValue("--bg");
    if (color)
      document
        .querySelector('meta[name="theme-color"]')
        ?.setAttribute("content", color.trim());
  }, [prefs.theme]);
  const [error, setError] = useState("");
  const [board, setBoard] = useState(initialBoard);
  const [previewBoard, setPreviewBoard] = useState(initialDashboard);

  const [panel, setPanel] = useState<
    "search" | "settings" | "filters" | "custom" | "context" | "more"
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
    // The offline copy can be some days old.
    setNow(Date.now());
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
  const activePlays = useMemo(() => all.filter((p) => !p.ignored), [all]);
  const plays = activePlays.filter(
    (p) =>
      (!view.drill || view.drill.ids.has(p.uuid)) &&
      matchesPlay(p, filters, bounds),
  );
  const active = chips(filters, items, prefs);
  // The Overview tab of Insights and Reports have their own controls. The
  // Period and the Filters of the header do not apply there.
  const ownControls =
    (page === "Insights" && view.section === "Overview" && !target) ||
    page === "Reports";
  // Start with the period selected last. Only a period that exists now counts.
  const restored = useRef(false);
  useEffect(() => {
    // A reload that restored the view also restored its period.
    if (restored.current || resumed.current) return;
    restored.current = true;
    const period = storedPeriod();
    if (
      period &&
      period !== filters.period &&
      period !== "Custom" &&
      (periods.some((p) => p === period) || years.includes(period))
    )
      apply({ ...filters, period });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  function choose(kind: Dimension, item: Player) {
    close();
    open({ kind, item });
  }
  function apply(next: Filters) {
    update({
      filters: next,
      query: "",
      drill: undefined,
      picked: undefined,
      sessionPlay: undefined,
      acquisitionPeriod: undefined,
    });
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
      ownChange();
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
  const editor = { prefs, save, saving: locked, close };
  const source = library.sample
    ? "Sample data"
    : temp
      ? "Local preview"
      : "My library";
  // A tap on the page that shows now goes to its top, as in other phone apps.
  function go(next: Page) {
    close();
    if (next === page && !target && !view.drill)
      window.scrollTo({ top: 0, behavior: "smooth" });
    else navigate(next);
  }
  const explorerProps: ExplorerProps = {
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
    saving: saving,
    revision: temp ? undefined : saved?.info.revision,
  };
  return (
    <Covers.Provider value={prefs.covers}>
      <div
        // The service worker finds the version of its copy here.
        data-version={version?.version}
        className={`shell ${prefs.theme} ${isLight(prefs.theme) ? "light" : ""} ${collapsed ? "compact" : ""}`}
      >
        <aside>
          <div className="brand">
            <Logo />
            <b>Game Night Atlas</b>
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
              <i>
                <Face player={library.me} />
                {library.me?.name.slice(0, 1).toUpperCase() || "?"}
              </i>
              <span className="min-w-0">
                <strong className="truncate block">
                  {library.me?.name || "Guest"}
                </strong>
                <small>{source}</small>
              </span>
            </button>
          </div>
        </aside>
        <main>
          <div className="mobile-bar">
            {target || view.drill ? (
              <button aria-label="Back" onClick={() => history.back()}>
                <ArrowLeft />
              </button>
            ) : (
              <Logo />
            )}
            <strong>{target ? targetNames[target.kind] : page}</strong>
            {/* The Board adds its edit button here (see the Board). */}
            <div id="bar-actions" />
            {!ownControls && target?.kind !== "play" && (
              <ContextPill
                filters={filters}
                count={active.length}
                open={() => setPanel("context")}
              />
            )}
          </div>
          <div className="topline">
            <button
              aria-label="Toggle sidebar"
              className="toggle"
              disabled={locked}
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
            <ThemeMenu
              theme={prefs.theme}
              disabled={locked}
              pick={(theme) => toggle({ theme })}
            />
            <button
              className="primary"
              disabled={offline}
              onClick={() => setModal("open")}
            >
              <Upload size={16} />
              Open backup
            </button>
          </div>
          <div className="content">
            <OfflineBar importedAt={saved?.info.importedAt} prefs={prefs} />
            {error && <p role="alert">{error}</p>}
            <header className={target ? "entity-header" : "page-header"}>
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
                      : target.kind === "games"
                        ? "Game · lifetime history"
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
              {target?.kind !== "play" && (
                // A page can add its own buttons here (see the Board).
                <div id="page-actions" className="flex items-center gap-2">
                  {!ownControls && (
                    <>
                      <label className="period">
                        <CalendarDays size={17} />
                        <select
                          aria-label="Period"
                          value={filters.period}
                          onChange={(e) => {
                            const period = e.target.value;
                            if (period === "Custom") setPanel("custom");
                            else {
                              rememberPeriod(period);
                              apply({ ...filters, period });
                            }
                          }}
                        >
                          {periodOptions(years, filters.period).map((y) => (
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
                    </>
                  )}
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
            {target?.kind !== "play" && !ownControls && !!active.length && (
              <div className="chips active-filters filter-chips">
                {active.map(({ label, clear }, i) => (
                  <button
                    key={i}
                    aria-label={"Remove " + label}
                    onClick={() => apply({ ...filters, ...clear })}
                  >
                    {label}
                    <X size={14} />
                  </button>
                ))}
                <button className="link" onClick={() => apply(emptyFilters())}>
                  Clear all
                </button>
              </div>
            )}
            <Boundary
              at={[
                page,
                view.section,
                target?.kind,
                target &&
                  (target.kind === "play" ? target.play.uuid : target.item.id),
              ].join("/")}
            >
              {page !== "Home" ? (
                <Explorer {...explorerProps} />
              ) : !library.plays.length ? (
                <article>
                  <h2>No active plays</h2>
                  <p>
                    Your library is saved. Open another backup to replace it.
                  </p>
                  <button
                    className="link mt-4"
                    disabled={offline}
                    onClick={() => setModal("open")}
                  >
                    Open backup <ArrowRight />
                  </button>
                </article>
              ) : (
                <Board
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
                      section: "Library statistics",
                    })
                  }
                  // The win rate of each game is on the player page of the
                  // owner of the library.
                  insights={(selection) => {
                    if (library.me)
                      open(
                        { kind: "players", item: library.me },
                        selection,
                        "Games",
                      );
                  }}
                  clear={() => apply(emptyFilters())}
                />
              )}
            </Boundary>
            <footer>
              {temp ? (
                <>
                  <span>Browser only · Reloading clears this preview.</span>
                  <button
                    className="link"
                    onClick={() => {
                      setLocalCorrections([]);
                      setTemp(undefined);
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
        <TabBar
          page={page}
          go={go}
          search={() => setPanel("search")}
          more={() => setPanel("more")}
        />
        {view.popup && <PlayPopup {...explorerProps} play={view.popup} />}
        {modal && (
          <ImportDialog
            prefs={prefs}
            details={modal === "details"}
            info={saved?.info ?? null}
            onClose={() => setModal(undefined)}
            onLocal={(lib) => {
              setLocalCorrections([]);
              setTemp(lib);
              setPreviewBoard(initialDashboard());
              reset(false);
              setModal(undefined);
            }}
          />
        )}
        {panel === "settings" && (
          <SettingsDialog
            {...editor}
            connected={connected}
            revision={temp ? undefined : saved?.info.revision}
          />
        )}
        {panel === "more" && (
          <MorePanel
            page={page}
            me={library.me}
            source={source}
            theme={prefs.theme}
            saving={saving}
            offline={offline}
            go={go}
            profile={() => library.me && choose("players", library.me)}
            pickTheme={(theme) => void toggle({ theme })}
            settings={() => setPanel("settings")}
            backup={() => {
              close();
              setModal("open");
            }}
            close={close}
          />
        )}
        {panel === "context" && (
          <ContextSheet
            filters={filters}
            years={years}
            active={active}
            plays={plays.length}
            prefs={prefs}
            apply={apply}
            custom={() => setPanel("custom")}
            more={() => setPanel("filters")}
            close={close}
          />
        )}
        {panel === "search" && (
          <SearchDialog
            items={items}
            plays={activePlays}
            me={library.me}
            prefs={prefs}
            choose={choose}
            close={close}
          />
        )}
        {(panel === "filters" || panel === "custom") && (
          <FilterDialog
            {...editor}
            // Filters work offline. Only a saved filter needs the server.
            saving={saving}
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
