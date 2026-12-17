"use client";
import { useId, useRef, useState } from "react";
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
  FileJson,
  X,
  Check,
  Database,
  Search,
  ChevronLeft,
  ChevronRight,
  Boxes,
} from "lucide-react";
import { demo } from "@/domain/sample";
import {
  preview,
  byFrequency,
  series,
  totals,
  type Game,
  type Player,
  type Play,
} from "@/domain/preview";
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
] as const;
type Page = (typeof pages)[number][0];
type Selection = { game?: Game; player?: Player };
const measures = [
  ["plays", "Total plays", Dices, "#9885ff"],
  ["games", "Games played", Boxes, "#43cebf"],
  ["minutes", "Playtime", Clock3, "#f5ad60"],
  ["players", "Players", UsersRound, "#64a4ff"],
] as const;
const format = (minutes: number) =>
  minutes ? `${Math.floor(minutes / 60)}h ${minutes % 60}m` : "—";
const date = (v: string) =>
  new Date(v.slice(0, 10) + "T12:00Z").toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });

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
  plays,
  choose,
  limit,
}: {
  plays: Play[];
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
            {count} {count === 1 ? "play" : "plays"}
          </span>
        </button>
      ))}
    </div>
  );
}
function Plays({
  plays,
  select,
}: {
  plays: Play[];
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
          <span>{date(p.date)}</span>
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
  initialTheme,
  connected,
}: {
  initialTheme: "dark" | "light";
  connected: boolean;
}) {
  const [library, setLibrary] = useState(demo);
  const [page, setPage] = useState<Page>("Dashboard");
  const [year, setYear] = useState("2025");
  const [light, setLight] = useState(initialTheme === "light");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [collapsed, setCollapsed] = useState(false);
  const [hours, setHours] = useState(false);
  const [query, setQuery] = useState("");
  const [index, setIndex] = useState(0);
  const [selection, setSelection] = useState<Selection>({});
  const [detail, setDetail] = useState<Play>();
  const [fileError, setFileError] = useState("");
  const [loading, setLoading] = useState(false);
  const fileDialog = useRef<HTMLDialogElement>(null);
  const prefs = useRef<HTMLDialogElement>(null);
  const playDialog = useRef<HTMLDialogElement>(null);
  const years = [...new Set(library.plays.map((p) => p.date.slice(0, 4)))];
  const plays = library.plays.filter(
    (p) => year === "All time" || p.date.startsWith(year),
  );
  const stats = totals(plays);
  const { labels, values } = series(plays, year);
  const term = query.trim().toLowerCase();
  const found = plays.filter(
    (p) =>
      (!selection.game || selection.game.id === p.game.id) &&
      (!selection.player ||
        p.players.some((r) => r.id === selection.player?.id)) &&
      (page === "Players"
        ? p.players.some((r) => r.name.toLowerCase().includes(term))
        : p.game.name.toLowerCase().includes(term)),
  );
  const size = 20;
  function navigate(to: Page, filter: Selection = {}) {
    setPage(to);
    setSelection(filter);
    setQuery("");
    setIndex(0);
    window.scrollTo(0, 0);
  }
  function showPlay(p: Play) {
    setDetail(p);
    playDialog.current?.showModal();
  }
  async function theme() {
    setSaving(true);
    setError("");
    setLight(!light);
    try {
      const res = await fetch("/api/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ theme: light ? "dark" : "light" }),
      });
      if (!res.ok) throw Error();
    } catch {
      setError(
        "Theme changed for this session only. Check the database connection and request headers.",
      );
    } finally {
      setSaving(false);
    }
  }
  async function load(file: File) {
    setLoading(true);
    setFileError("");
    try {
      if (file.size > 32 * 1024 * 1024)
        throw Error("Preview supports files up to 32 MB.");
      const result = preview(await file.text());
      setLibrary(result);
      setYear("All time");
      navigate("Dashboard");
      fileDialog.current?.close();
    } catch (e) {
      setFileError(
        e instanceof Error && !(e instanceof SyntaxError)
          ? e.message
          : "Unable to read this JSON file.",
      );
    } finally {
      setLoading(false);
    }
  }
  const title = selection.game?.name || selection.player?.name;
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
          <button title="Settings" onClick={() => prefs.current?.showModal()}>
            <Settings2 />
            <span>Settings</span>
          </button>
          <div className="profile">
            <i>{library.me?.name.slice(0, 1).toUpperCase() || "?"}</i>
            <span className="min-w-0">
              <strong className="truncate block">
                {library.me?.name || "Guest"}
              </strong>
              <small>{library.sample ? "Sample data" : "Local preview"}</small>
            </span>
          </div>
        </div>
      </aside>
      <main>
        <div className="topline">
          <button
            aria-label="Toggle sidebar"
            className="toggle"
            onClick={() => setCollapsed(!collapsed)}
          >
            <PanelLeft size={19} />
          </button>
          <span className="crumb">
            Workspace <ChevronRight size={14} /> <strong>{page}</strong>
          </span>
          <button
            className="icon ml-auto"
            aria-label="Toggle theme"
            disabled={saving}
            onClick={theme}
          >
            {light ? <Moon /> : <Sun />}
          </button>
          <button
            className="primary"
            onClick={() => {
              setFileError("");
              fileDialog.current?.showModal();
            }}
          >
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
                    : "Exploring your backup in this browser."
                  : `${plays.length} plays in this period`}
              </p>
            </div>
            <label className="period">
              <CalendarDays size={17} />
              <select
                aria-label="Period"
                value={year}
                onChange={(e) => {
                  setYear(e.target.value);
                  setIndex(0);
                }}
              >
                {[...years, "All time"].map((y) => (
                  <option key={y}>{y}</option>
                ))}
              </select>
              <ChevronDown size={16} />
            </label>
          </header>
          {page === "Dashboard" ? (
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
                              {Math.floor(stats.minutes / 60)}
                              <small>h</small> {stats.minutes % 60}
                              <small>m</small>
                            </>
                          ) : (
                            "—"
                          )
                        ) : (
                          stats[key]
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
                    plays={plays}
                    choose={(game) => navigate("Plays", { game })}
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
                <Plays plays={plays.slice(0, 5)} select={showPlay} />
              </article>
            </>
          ) : (
            <article>
              <div className="heading wrap">
                {title && (
                  <button className="link" onClick={() => navigate("Plays")}>
                    {title}
                    <X />
                  </button>
                )}
                <label className="search">
                  <Search size={16} />
                  <input
                    aria-label="Search"
                    value={query}
                    placeholder={
                      page === "Players" ? "Search players" : "Search games"
                    }
                    onChange={(e) => {
                      setQuery(e.target.value);
                      setIndex(0);
                    }}
                  />
                </label>
              </div>
              {!found.length ? (
                <p className="py-8 text-center">
                  No matching plays in this period.
                </p>
              ) : page === "Games" ? (
                <GameList
                  plays={found}
                  choose={(game) => navigate("Plays", { game })}
                />
              ) : page === "Players" ? (
                <div className="games">
                  {byFrequency(found, (p) => p.players)
                    .filter((r) => r.item.name.toLowerCase().includes(term))
                    .map(({ item, count }) => (
                      <button
                        key={item.id}
                        onClick={() => navigate("Plays", { player: item })}
                      >
                        <i className="avatar">{item.name.slice(0, 1)}</i>
                        <strong className="flex-1 text-left">
                          {item.name}
                        </strong>
                        {count} plays
                        <ChevronRight size={16} />
                      </button>
                    ))}
                </div>
              ) : (
                <>
                  <Plays
                    plays={found.slice(index, index + size)}
                    select={showPlay}
                  />
                  <div className="pagination">
                    <button
                      aria-label="Previous page"
                      disabled={!index}
                      onClick={() => setIndex(index - size)}
                    >
                      <ChevronLeft />
                    </button>
                    {index + 1}–{Math.min(index + size, found.length)} of{" "}
                    {found.length}
                    <button
                      aria-label="Next page"
                      disabled={index + size >= found.length}
                      onClick={() => setIndex(index + size)}
                    >
                      <ChevronRight />
                    </button>
                  </div>
                </>
              )}
            </article>
          )}
          <footer>
            {library.sample
              ? "Sample data · Open a BG Stats JSON file to preview your own plays."
              : "Local preview · Reloading clears this backup."}
            {!library.sample && (
              <button
                className="link"
                onClick={() => {
                  setLibrary(demo);
                  setDetail(undefined);
                  setYear("2025");
                  navigate("Dashboard");
                }}
              >
                Close preview
              </button>
            )}
          </footer>
        </div>
      </main>
      <dialog ref={fileDialog} aria-label="Open backup">
        <div className="heading">
          <h2>Open backup</h2>
          <button
            aria-label="Close"
            onClick={() => fileDialog.current?.close()}
          >
            <X />
          </button>
        </div>
        <p>
          Preview a BG Stats JSON export. The file stays in your browser and
          clears on reload. No records are saved.
        </p>
        <label className="drop">
          <FileJson size={28} />
          {loading ? "Reading…" : "Choose JSON file"}
          <input
            type="file"
            className="sr-only"
            accept=".json,application/json"
            disabled={loading}
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void load(f);
              e.target.value = "";
            }}
          />
        </label>
        {fileError && <p role="alert">{fileError}</p>}
      </dialog>
      <dialog ref={prefs} aria-label="Settings">
        <div className="heading">
          <h2>Settings</h2>
          <button aria-label="Close" onClick={() => prefs.current?.close()}>
            <X />
          </button>
        </div>
        <p>Appearance</p>
        <div className="tabs">
          {["Dark", "Light"].map((x, i) => (
            <button
              key={x}
              disabled={saving}
              aria-pressed={light === !!i}
              onClick={() => {
                if (light !== !!i) void theme();
              }}
            >
              {light === !!i && <Check size={16} />}
              {x}
            </button>
          ))}
        </div>
        <p className="flex items-center gap-2">
          <Database size={16} />
          {connected ? "Database connected" : "Settings storage unavailable"}
        </p>
        {error && <p role="alert">{error}</p>}
      </dialog>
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
              {date(detail.date)} ·{" "}
              {detail.minutes ? format(detail.minutes) : "Duration unknown"}
            </p>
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
