"use client";
import { useId, useState, useEffect, useMemo } from "react";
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
  ArrowLeft,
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
  numberText,
  playDay,
  timestamp,
  type Preferences,
  type Dimension,
  type Filters,
} from "@/domain/workspace";
import { Explorer } from "./explorer";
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
  const { view, update, navigate, reset, open } = useNavigation(library.sample);
  const { page, filters, target } = view;
  const [prefs, setPrefs] = useState(initialPrefs);
  const { collapsed } = prefs;
  const light = prefs.theme === "light";
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [hours, setHours] = useState(false);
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
  const years = [...new Set(all.map((p) => p.date.slice(0, 4)))];
  const bounds = dateBounds(filters, today, prefs.weekStart);
  const activePlays = all.filter((p) => !p.ignored);
  const plays = activePlays.filter((p) => matchesPlay(p, filters, bounds));
  const active = chips(filters, items, prefs);
  const stats = totals(plays);
  const { labels, values } =
    page === "Dashboard" ? series(plays, bounds) : { labels: [], values: [] };
  function choose(kind: Dimension, item: Player) {
    close();
    open({ kind, item });
  }
  function apply(next: Filters) {
    update({ filters: next, query: "" });
  }
  function showPlay(play: Play) {
    open({ kind: "play", play });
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
              {target && (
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
                  : page === "Dashboard"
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
                    : page === "Games"
                      ? "Explore your collection and play history."
                      : null}
              </p>
            </div>
            {target?.kind !== "play" && (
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
            )}
          </header>
          {target?.kind !== "play" && !!active.length && (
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
          {page !== "Dashboard" ? (
            <Explorer
              view={view}
              update={update}
              open={open}
              library={library}
              all={all}
              plays={plays}
              bounds={bounds}
              prefs={prefs}
              favorite={favorite}
              stars={stars}
              saving={saving}
              revision={temp ? undefined : saved?.info.revision}
            />
          ) : !library.plays.length ? (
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
          ) : (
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
                    <button
                      className="link"
                      onClick={() => navigate("Games", undefined, "Played")}
                    >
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
          )}
          <footer>
            {temp ? (
              <>
                <span>Browser only · Reloading clears this preview.</span>
                <button
                  className="link"
                  onClick={() => {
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
      {modal && (
        <ImportDialog
          prefs={prefs}
          details={modal === "details"}
          info={saved?.info ?? null}
          onClose={() => setModal(undefined)}
          onLocal={(lib) => {
            setTemp(lib);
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
                    filters.start || bounds.start || all.at(-1)?.date || today,
                  end: filters.end || bounds.end || all[0]?.date || today,
                }
              : filters
          }
          apply={apply}
        />
      )}
    </div>
  );
}
