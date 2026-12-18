"use client";
import { useId, useRef, useState, useEffect, useMemo } from "react";
import dynamic from "next/dynamic";
import {
  LayoutDashboard,
  LibraryBig,
  History,
  UsersRound,
  Settings2,
  Clock3,
  Dices,
  CalendarDays,
  ChevronDown,
  ArrowRight,
  Upload,
  Sun,
  Moon,
  PanelLeft,
  X,
  MapPin,
  SlidersHorizontal,
  Search,
  ChevronLeft,
  ChevronRight,
  Boxes,
} from "lucide-react";
import { demo } from "@/domain/sample";
import {
  type Library,
  byFrequency,
  series,
  totals,
  type Game,
  type Player,
  type Play,
} from "@/domain/preview";
import {
  catalog,
  chips,
  dayInZone,
  dateBounds,
  dateText,
  emptyFilters,
  keyFor,
  matchesPlay,
  normalizeSearch,
  numberText,
  playDay,
  timestamp,
  type Preferences,
  type Dimension,
  type Filters,
} from "@/domain/workspace";
import { useNavigation } from "./use-navigation";
import { SearchDialog, SettingsDialog } from "./workspace-dialogs";
import { FilterDialog, periodOptions } from "./filter-dialog";
import { ImportDialog } from "./import-dialog";
import type { LastImport } from "@/domain/import";
import { Art } from "./art";
const Trend = dynamic(() => import("./trend"), {
  ssr: false,
  loading: () => <div className="trend" />,
});
const pages = [
  ["Dashboard", LayoutDashboard],
  ["Games", LibraryBig],
  ["Plays", History],
  ["Players", UsersRound],
  ["Locations", MapPin],
] as const;
const measures = [
  ["plays", "Total plays", Dices, "#9885ff"],
  ["games", "Games played", Boxes, "#43cebf"],
  ["minutes", "Playtime", Clock3, "#f5ad60"],
  ["players", "Players", UsersRound, "#64a4ff"],
] as const;
const format = (minutes: number) =>
  minutes ? `${Math.floor(minutes / 60)}h ${minutes % 60}m` : "—";
function Spark({ points, color }: { points: number[]; color: string }) {
  const id = useId();
  const max = Math.max(...points, 1),
    min = Math.min(...points);
  const path = points
    .map(
      (y, i) =>
        `${i ? "L" : "M"}${(i * 96) / Math.max(1, points.length - 1)} ${30 - ((y - min) * 26) / (max - min || 1)}`,
    )
    .join(" ");
  return (
    <svg viewBox="0 0 96 40" width="90" height="40" aria-hidden="true">
      <defs>
        <linearGradient id={id} x2="0" y2="1">
          <stop stopColor={color} stopOpacity=".32" />
          <stop offset="1" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={path + " L96 40 H0 Z"} fill={`url(#${id})`} />
      <path
        d={path}
        fill="none"
        stroke={color}
        strokeLinejoin="round"
        strokeWidth="2"
      />
    </svg>
  );
}
function GameList({
  prefs,
  plays,
  choose,
  limit,
}: {
  plays: Play[];
  prefs: Preferences;
  choose: (g: Game) => void;
  limit?: number;
}) {
  const rows = byFrequency(plays, (p) => [p.game]);
  return (
    <div className="games">
      {rows.slice(0, limit).map(({ item, count }) => (
        <button key={item.id} onClick={() => choose(item)}>
          <Art game={item} />
          <span className="min-w-0 flex-1 text-left">
            <strong className="truncate block">{item.name}</strong>
            <span className="track">
              <span style={{ width: `${(100 * count) / rows[0].count}%` }} />
            </span>
          </span>
          <span>
            {numberText(count, prefs)} {count === 1 ? "play" : "plays"}
          </span>
        </button>
      ))}
    </div>
  );
}
function Plays({
  prefs,
  plays,
  select,
}: {
  plays: Play[];
  prefs: Preferences;
  select: (p: Play) => void;
}) {
  return (
    <div className="plays">
      {plays.map((p, i) => (
        <button onClick={() => select(p)} key={i}>
          <span className="flex items-center gap-3 min-w-0">
            <Art game={p.game} />
            <strong className="truncate">{p.game.name}</strong>
          </span>
          <span>{dateText(p.date, prefs)}</span>
          <span>
            <UsersRound />
            {p.players.length}
          </span>
          <span>
            <Clock3 />
            {format(p.minutes)}
          </span>
          <span className="truncate">
            {p.coop
              ? "Cooperative"
              : p.winners.map((r) => r.name).join(", ") || "—"}
          </span>
          <ChevronRight size={16} />
        </button>
      ))}
    </div>
  );
}

export default function Dashboard({
  initialPrefs,
  initialNow,
  connected,
  saved,
}: {
  saved: { library: Library; info: LastImport } | null;
  initialPrefs: Preferences;
  initialNow: number;
  connected: boolean;
}) {
  const [temp, setTemp] = useState<Library>();
  const library = temp ?? saved?.library ?? demo;
  const [modal, setModal] = useState<"open" | "details">();
  const { view, update, navigate, reset } = useNavigation(library.sample);
  const { page, filters, query } = view;
  const [prefs, setPrefs] = useState(initialPrefs);
  const { collapsed } = prefs;
  const light = prefs.theme === "light";
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [hours, setHours] = useState(false);
  const [detail, setDetail] = useState<Play>();
  const [panel, setPanel] = useState<
    "search" | "settings" | "filters" | "custom"
  >();
  const close = () => setPanel(undefined);
  const playDialog = useRef<HTMLDialogElement>(null);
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
      library.plays
        .map((p) => ({
          ...p,
          originalDate: p.date,
          date: playDay(p.date, prefs),
        }))
        .sort((a, b) => b.date.localeCompare(a.date)),
    [library, prefs.timeZone],
  );
  const years = [...new Set(all.map((p) => p.date.slice(0, 4)))];
  const bounds = dateBounds(filters, today, prefs.weekStart);
  const plays = all.filter((p) => matchesPlay(p, filters, bounds));
  const active = chips(filters, items, prefs);
  const stats = totals(plays);
  const { labels, values } = series(plays, bounds);
  const term = normalizeSearch(query);
  const matches = (item: Player) => normalizeSearch(item.name).includes(term);
  const peopleOrPlaces = (p: Play) =>
    page === "Players" ? p.players : p.place ? [p.place] : [];
  const found = plays.filter((p) =>
    page === "Players" || page === "Locations"
      ? peopleOrPlaces(p).some(matches)
      : matches(p.game),
  );
  const size = 20;
  const index = view.index < found.length ? view.index : 0;
  function choose(kind: Dimension, item: Player) {
    close();
    navigate("Plays", {
      ...filters,
      [kind]: [keyFor(item)],
      match: kind === "players" ? "Any" : filters.match,
    });
  }
  function apply(next: Filters) {
    update({ filters: next, query: "" });
  }
  function showPlay(p: Play) {
    setDetail(p);
    playDialog.current?.showModal();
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
  return (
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
            title="Settings"
            disabled={saving}
            onClick={() => setPanel("settings")}
          >
            <Settings2 />
            <span>Settings</span>
          </button>
          <div className="profile">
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
          </div>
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
          <span className="crumb">
            Workspace <ChevronRight size={14} /> <strong>{page}</strong>
          </span>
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
              <h1>{page}</h1>
              <p>
                {page === "Dashboard"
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
                  : `${numberText(plays.length, prefs)} matching ${plays.length === 1 ? "play" : "plays"}`}
              </p>
            </div>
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
            </div>
          </header>
          {!!active.length && (
            <div className="chips active-filters">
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
          {!library.plays.length ? (
            <article>
              <h2>No active plays</h2>
              <p>Your library is saved. Open another backup to replace it.</p>
              <button className="link mt-4" onClick={() => setModal("open")}>
                Open backup <ArrowRight />
              </button>
            </article>
          ) : !plays.length ? (
            <article className="empty">
              <h2>No matching plays</h2>
              <p>Try a wider period or remove a filter.</p>
              <button className="link" onClick={() => apply(emptyFilters())}>
                Clear filters
              </button>
            </article>
          ) : page === "Dashboard" ? (
            <>
              <section className="metrics">
                {measures.map(([key, label, Icon, color]) => (
                  <article key={key}>
                    <div className="metric-name">
                      <span style={{ color, backgroundColor: color + "1c" }}>
                        <Icon size={18} />
                      </span>
                      {label}
                    </div>
                    <div className="number">
                      <b>
                        {key === "minutes" ? (
                          stats.minutes ? (
                            <>
                              {numberText(
                                Math.floor(stats.minutes / 60),
                                prefs,
                              )}
                              <small>h</small> {stats.minutes % 60}
                              <small>m</small>
                            </>
                          ) : (
                            "—"
                          )
                        ) : (
                          numberText(stats[key], prefs)
                        )}
                      </b>
                      <Spark color={color} points={values.map((v) => v[key])} />
                    </div>
                  </article>
                ))}
              </section>
              <div className="columns">
                <article className="activity">
                  <div className="heading">
                    <h2>Activity</h2>
                    <div className="tabs">
                      {["Plays", "Playtime"].map((x, i) => (
                        <button
                          key={x}
                          aria-pressed={hours === !!i}
                          onClick={() => setHours(!!i)}
                        >
                          {x}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="legend">
                    <i />
                    {hours ? "Recorded hours" : "Number of plays"}
                  </div>
                  <Trend
                    labels={labels}
                    points={values.map((v) =>
                      hours ? Number((v.minutes / 60).toFixed(1)) : v.plays,
                    )}
                    unit={hours ? "Hours" : "Plays"}
                    light={light}
                  />
                </article>
                <article>
                  <div className="heading">
                    <h2>Most played</h2>
                    <button className="link" onClick={() => navigate("Games")}>
                      View all <ArrowRight />
                    </button>
                  </div>
                  <GameList
                    prefs={prefs}
                    plays={plays}
                    choose={(game) => choose("games", game)}
                    limit={5}
                  />
                </article>
              </div>
              <article>
                <div className="heading">
                  <h2>Recent plays</h2>
                  <button className="link" onClick={() => navigate("Plays")}>
                    View all <ArrowRight />
                  </button>
                </div>
                <Plays
                  prefs={prefs}
                  plays={plays.slice(0, 5)}
                  select={showPlay}
                />
              </article>
            </>
          ) : (
            <article>
              <div className="heading wrap">
                <label className="search">
                  <Search size={16} />
                  <input
                    aria-label="Search"
                    value={query}
                    placeholder={
                      page === "Players"
                        ? "Search players"
                        : page === "Locations"
                          ? "Search locations"
                          : "Search games"
                    }
                    onChange={(e) => {
                      update({ query: e.target.value });
                    }}
                  />
                </label>
              </div>
              {!found.length ? (
                <p className="py-8 text-center">
                  No matching {page.toLowerCase()}.{" "}
                  {query && (
                    <button
                      className="link"
                      onClick={() => update({ query: "" })}
                    >
                      Clear search
                    </button>
                  )}
                </p>
              ) : page === "Games" ? (
                <GameList
                  prefs={prefs}
                  plays={found}
                  choose={(game) => choose("games", game)}
                />
              ) : page === "Players" || page === "Locations" ? (
                <div className="games">
                  {byFrequency(found, peopleOrPlaces)
                    .filter((r) => matches(r.item))
                    .map(({ item, count }) => (
                      <button
                        key={item.id}
                        onClick={() =>
                          choose(
                            page === "Players" ? "players" : "locations",
                            item,
                          )
                        }
                      >
                        <i className="avatar">
                          {page === "Players" ? (
                            item.name.slice(0, 1)
                          ) : (
                            <MapPin size={16} />
                          )}
                        </i>
                        <strong className="flex-1 text-left truncate">
                          {item.name}
                        </strong>
                        {numberText(count, prefs)}{" "}
                        {count === 1 ? "play" : "plays"}
                        <ChevronRight size={16} />
                      </button>
                    ))}
                </div>
              ) : (
                <>
                  <Plays
                    prefs={prefs}
                    plays={found.slice(index, index + size)}
                    select={showPlay}
                  />
                  <div className="pagination">
                    <button
                      aria-label="Previous page"
                      disabled={!index}
                      onClick={() => update({ index: index - size })}
                    >
                      <ChevronLeft />
                    </button>
                    {index + 1}–{Math.min(index + size, found.length)} of{" "}
                    {found.length}
                    <button
                      aria-label="Next page"
                      disabled={index + size >= found.length}
                      onClick={() => update({ index: index + size })}
                    >
                      <ChevronRight />
                    </button>
                  </div>
                </>
              )}
            </article>
          )}
          <footer>
            {temp ? (
              <>
                <span>Browser only · Reloading clears this preview.</span>
                <button
                  className="link"
                  onClick={() => {
                    setTemp(undefined);
                    setDetail(undefined);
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
      {modal && (
        <ImportDialog
          prefs={prefs}
          details={modal === "details"}
          info={saved?.info ?? null}
          onClose={() => setModal(undefined)}
          onLocal={(lib) => {
            setTemp(lib);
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
          plays={all}
          today={today}
          scope={temp ? "local" : library.sample ? "sample" : "saved"}
          initial={
            panel === "custom"
              ? {
                  ...filters,
                  period: "Custom",
                  start:
                    filters.start || bounds.start || all.at(-1)?.date || today,
                  end: filters.end || bounds.end || all[0]?.date || today,
                }
              : filters
          }
          apply={apply}
        />
      )}
      <dialog ref={playDialog} aria-label="Play details">
        <div className="heading">
          <h2>Play details</h2>
          <button
            aria-label="Close"
            onClick={() => playDialog.current?.close()}
          >
            <X />
          </button>
        </div>
        {detail && (
          <>
            <h3 className="flex items-center gap-3 mt-4">
              <Art game={detail.game} />
              {detail.game.name}
            </h3>
            <p>
              {timestamp(detail.originalDate ?? detail.date, prefs)} ·{" "}
              {detail.minutes ? format(detail.minutes) : "Duration unknown"}
            </p>
            {detail.place && <p>Location · {detail.place.name}</p>}
            <p>Players · {detail.players.map((p) => p.name).join(", ")}</p>
            <p>
              Recorded winners ·{" "}
              {detail.winners.map((p) => p.name).join(", ") || "None"}
            </p>
          </>
        )}
      </dialog>
    </div>
  );
}
