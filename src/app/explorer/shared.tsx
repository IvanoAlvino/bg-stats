import type { ReportState } from "@/domain/templates";
import type { Goals } from "../goals/use-goals";
import type { Correction } from "@/domain/sessions";
import { createContext, useContext, type ReactNode } from "react";
import {
  ArrowDownUp,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Layers,
  MapPin,
  NotebookPen,
  Search,
  Sparkles,
  Star,
  Trophy,
  Users,
  X,
} from "lucide-react";
import {
  chips,
  dateText,
  emptyFilters,
  keyFor,
  numberText,
  type Filters,
  type Preferences,
  type Dimension,
} from "@/domain/workspace";
import type { Game, Player, Play, Library } from "@/domain/preview";
import type { Target, View } from "../use-navigation";
import { Art } from "../art";
import { playResult, winnersOf } from "@/domain/activity";
import { mission } from "@/domain/contests";

export type ExplorerProps = {
  localCorrections: Correction[];
  setLocalCorrections: (value: Correction[]) => void;
  showSession: (id: string) => void;
  view: View;
  today: string;
  goals: Goals;
  reports: ReportState | null;
  storeReports: (s: ReportState) => void;
  inspect: (title: string, rows: Play[], filters: Filters) => void;
  analyze: (item: Partial<View>) => void;
  update: (patch: Partial<View>) => void;
  open: (target: Target, filters?: Filters, section?: string) => void;
  library: Library;
  all: Play[];
  plays: Play[];
  bounds: { start: string; end: string };
  prefs: Preferences;
  stars: string[];
  favorite: (game: Game) => void;
  saving: boolean;
  revision?: number;
};
export const Context = createContext<ExplorerProps | null>(null);
export const useExplorer = () => useContext(Context)!;
export function duration(minutes: number) {
  return minutes
    ? [
        Math.floor(minutes / 60) ? Math.floor(minutes / 60) + "h" : "",
        minutes % 60 ? (minutes % 60) + "m" : "",
      ]
        .filter(Boolean)
        .join(" ")
    : "—";
}
export function Favorite({ game }: { game: Game }) {
  const { favorite, stars, saving } = useExplorer();
  const active = stars.includes(keyFor(game));
  return (
    <button
      aria-pressed={active}
      disabled={saving}
      className="star icon"
      onClick={() => favorite(game)}
      aria-label={"Favorite " + game.name}
    >
      <Star size={17} fill={active ? "currentColor" : "none"} />
    </button>
  );
}
export function Find({ placeholder }: { placeholder: string }) {
  const { view, update } = useExplorer();
  return (
    <label className="search">
      <Search size={16} />
      <input
        aria-label={placeholder}
        placeholder={placeholder}
        value={view.query}
        onChange={(e) => update({ query: e.target.value })}
      />
      {view.query && (
        <button aria-label="Clear search" onClick={() => update({ query: "" })}>
          <X size={15} />
        </button>
      )}
    </label>
  );
}
export function Select({
  name,
  value,
  choices,
  set,
}: {
  name: string;
  value: string;
  choices: readonly string[];
  set: (v: string) => void;
}) {
  return (
    <select
      aria-label={name}
      value={value}
      onChange={(e) => set(e.target.value)}
    >
      {choices.map((v) => (
        <option key={v}>{v}</option>
      ))}
    </select>
  );
}
// A select box with a visible label inside one control, e.g. "Sort by
// Newest first". Stored values stay short; labels say what they do.
export function LabeledSelect({
  label,
  value,
  choices,
  set,
  sort,
}: {
  label: string;
  value: string;
  choices: readonly { value: string; label: string }[];
  set: (v: string) => void;
  /** Show the sort icon. */
  sort?: boolean;
}) {
  return (
    <label className="labeled-select">
      {sort && <ArrowDownUp size={15} aria-hidden />}
      <span>{label}</span>
      <select value={value} onChange={(e) => set(e.target.value)}>
        {choices.map((c) => (
          <option key={c.value} value={c.value}>
            {c.label}
          </option>
        ))}
      </select>
    </label>
  );
}
// On/off filter buttons in one group, e.g. "Show only: First plays, With notes".
export function Toggles({
  label,
  options,
}: {
  label: string;
  options: { label: string; on: boolean; set: (on: boolean) => void }[];
}) {
  return (
    <div className="toggles" role="group" aria-label={label}>
      <span>{label}</span>
      {options.map((o) => (
        <button key={o.label} aria-pressed={o.on} onClick={() => o.set(!o.on)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}
export function Switch({
  name,
  options,
  selected,
  set,
}: {
  name: string;
  options: readonly string[];
  selected: string;
  set: (v: string) => void;
}) {
  return (
    <div className="tabs" role="group" aria-label={name}>
      {options.map((option) => (
        <button
          key={option}
          aria-pressed={selected === option}
          onClick={() => set(option)}
        >
          {option}
        </button>
      ))}
    </div>
  );
}
export function NoRows({ children }: { children: ReactNode }) {
  const { update, view } = useExplorer();
  if (
    view.target &&
    view.filters.period === "All time" &&
    !chips(view.filters, { games: [], players: [], locations: [] }).length
  )
    return <p>No active plays recorded.</p>;
  return (
    <div className="empty">
      <p>{children}</p>
      <button
        className="link"
        onClick={() =>
          update({
            drill: undefined,
            filters: emptyFilters(),
            query: "",
            tab: "All",
            role: "",
            expansion: "",
            notes: false,
            rating: "All ratings",
            kind: "Any type",
            status: "Active",
          })
        }
      >
        Clear filters
      </button>
    </div>
  );
}
export function LinkTo({
  kind,
  item,
  children,
}: {
  kind: Dimension;
  item: Player;
  children?: ReactNode;
}) {
  const { open } = useExplorer();
  return (
    <button className="link entity" onClick={() => open({ kind, item })}>
      {children ?? item.name}
    </button>
  );
}
export function usePage<T>(items: T[], size = 24) {
  const { view, update, prefs } = useExplorer();
  const start = view.index < items.length ? view.index : 0;
  const end = Math.min(start + size, items.length);
  const pager =
    items.length > size ? (
      <div className="pagination">
        <button
          aria-label="Previous page"
          disabled={start === 0}
          onClick={() => update({ index: Math.max(0, start - size) })}
        >
          <ChevronLeft />
        </button>
        {numberText(start + 1, prefs)}–{numberText(end, prefs)} of{" "}
        {numberText(items.length, prefs)}
        <button
          aria-label="Next page"
          disabled={end === items.length}
          onClick={() => update({ index: end })}
        >
          <ChevronRight />
        </button>
      </div>
    ) : null;
  return { rows: items.slice(start, end), pager };
}

/** Up to two initials, for example "AL" for "Ada Lovelace". */
function initials(name: string) {
  const words = name.trim().split(/\s+/).filter(Boolean);
  return (
    words.length > 1 ? words[0][0] + words[1][0] : name.slice(0, 2)
  ).toUpperCase();
}
/** A stable avatar color per player, so a person looks the same everywhere. */
const avatarTones = 6;
const toneOf = (p: Player) => (p.id * 7 + 3) % avatarTones;
const weekday = (day: string) =>
  new Date(day.slice(0, 10) + "T12:00Z").toLocaleDateString("en-GB", {
    weekday: "short",
    timeZone: "UTC",
  });

/**
 * The result in the same words as Home and Sessions ("Winner: Ada",
 * "Won together"), with a trophy for a win. Unknown results show `empty`.
 */
function PlayOutcome({
  play,
  score,
  empty,
}: {
  play: Play;
  /** Show the score of a single winner. */
  score?: boolean;
  empty?: string;
}) {
  const { library } = useExplorer();
  const text = playResult(play, library.me?.id);
  if (!text)
    return empty ? (
      <span className="play-outcome none">{empty}</span>
    ) : null;
  const won = play.coop ? mission(play) === true : true;
  const winners = play.coop ? [] : winnersOf(play);
  const top =
    score && winners.length === 1
      ? play.results?.find(
          (r) => r.player.id === winners[0].id && r.score?.trim(),
        )
      : undefined;
  return (
    <span className={"play-outcome" + (won ? " won" : "")} title={text}>
      {won ? <Trophy size={14} aria-hidden /> : <Users size={14} aria-hidden />}
      <b>{text}</b>
      {top && <em>{top.score}</em>}
    </span>
  );
}

/** Overlapping player initials. Winners get a gold ring. */
function PlayerStack({ play, max = 4 }: { play: Play; max?: number }) {
  const { library } = useExplorer();
  const winners = new Set(winnersOf(play).map((p) => p.id));
  const shown = play.players.slice(0, max);
  const more = play.players.length - shown.length;
  return (
    <span
      className="people-stack"
      title={play.players.map((p) => p.name).join(", ")}
    >
      {shown.map((p) => (
        <i
          key={p.id}
          aria-hidden
          className={
            "tone-" +
            toneOf(p) +
            (winners.has(p.id) ? " winner" : "") +
            (library.me?.id === p.id ? " me" : "")
          }
        >
          {initials(p.name)}
        </i>
      ))}
      {more > 0 && (
        <i className="more" aria-hidden>
          +{more}
        </i>
      )}
      <span className="sr-only">
        {play.players.length}{" "}
        {play.players.length === 1 ? "player" : "players"}:{" "}
        {play.players.map((p) => p.name).join(", ")}
      </span>
    </span>
  );
}

/** First play, notes and ignored markers. */
function PlayBadges({ play }: { play: Play }) {
  const first = play.results?.some((r) => r.first);
  if (!first && !play.hasNotes && !play.ignored) return null;
  return (
    <span className="play-badges">
      {first && (
        <span className="play-badge first">
          <Sparkles size={12} aria-hidden /> First play
        </span>
      )}
      {play.hasNotes && (
        <span className="play-badge" title="Has notes">
          <NotebookPen size={12} aria-label="Has notes" />
        </span>
      )}
      {play.ignored && <span className="play-badge">Ignored</span>}
    </span>
  );
}

/** The location and the expansions, with icons. */
function PlayMeta({ play, date }: { play: Play; date?: string }) {
  const expansions = play.expansions?.length ?? 0;
  return (
    <small className="play-meta">
      {date && <span>{date}</span>}
      {play.place && (
        <span>
          <MapPin size={12} aria-hidden />
          {play.place.name}
        </span>
      )}
      {!!expansions && (
        <span>
          <Layers size={12} aria-hidden />
          {expansions} {expansions === 1 ? "expansion" : "expansions"}
        </span>
      )}
    </small>
  );
}

/** One play as a card: the cover on a blurred backdrop, then the result. */
function PlayCard({ play }: { play: Play }) {
  const { open, prefs } = useExplorer();
  return (
    <button
      className="play-tile"
      onClick={() => open({ kind: "play", play })}
      aria-label={play.game.name + ", " + dateText(play.date, prefs)}
    >
      <span className="play-tile-art">
        <span className="play-tile-backdrop" aria-hidden>
          <Art game={play.game} />
        </span>
        <Art game={play.game} />
        <span className="play-tile-date">
          {weekday(play.date)} · {dateText(play.date, prefs)}
        </span>
        <PlayBadges play={play} />
      </span>
      <span className="play-tile-body">
        <strong>{play.game.name}</strong>
        <PlayMeta play={play} />
        <PlayOutcome play={play} score empty="No result recorded" />
      </span>
      <span className="play-tile-foot">
        <PlayerStack play={play} />
        {!!play.minutes && (
          <span className="play-time">
            <Clock3 size={13} aria-hidden />
            {duration(play.minutes)}
          </span>
        )}
      </span>
    </button>
  );
}

/** One play as a row: cover, name, result, players and duration. */
function PlayRow({ play, dated }: { play: Play; dated?: boolean }) {
  const { open, prefs } = useExplorer();
  return (
    <button
      className="play-row"
      onClick={() => open({ kind: "play", play })}
      aria-label={play.game.name + ", " + dateText(play.date, prefs)}
    >
      <Art game={play.game} />
      <span className="play-row-main">
        <span className="play-row-title">
          <strong>{play.game.name}</strong>
          <PlayBadges play={play} />
        </span>
        <PlayMeta
          play={play}
          date={dated ? dateText(play.date, prefs) : undefined}
        />
      </span>
      <span className="play-row-result">
        <PlayOutcome play={play} />
      </span>
      <PlayerStack play={play} max={3} />
      <span className="play-time">
        {play.minutes ? (
          <>
            <Clock3 size={13} aria-hidden />
            {duration(play.minutes)}
          </>
        ) : (
          "—"
        )}
      </span>
      <ChevronRight size={16} className="play-row-go" aria-hidden />
    </button>
  );
}

/** A day of the timeline: weekday and date, then the plays and time of the day. */
function DayHeader({ plays }: { plays: Play[] }) {
  const { prefs } = useExplorer();
  const minutes = plays.reduce((sum, p) => sum + p.minutes, 0);
  return (
    <h3 className="day-header">
      <span>
        <b>{weekday(plays[0].date)}</b> {dateText(plays[0].date, prefs)}
      </span>
      <small>
        {plays.length} {plays.length === 1 ? "play" : "plays"}
        {minutes ? " · " + duration(minutes) : ""}
      </small>
    </h3>
  );
}

export function HistoryList({
  items,
  mode = "Table",
}: {
  items: Play[];
  mode?: string;
}) {
  const { rows, pager } = usePage(items, 20);
  if (!items.length) return <NoRows>No matching plays.</NoRows>;
  // Runs of plays on the same day, in the sort order, for the day headers.
  const days: Play[][] = [];
  for (const play of rows)
    if (days.at(-1)?.[0].date.slice(0, 10) === play.date.slice(0, 10))
      days.at(-1)!.push(play);
    else days.push([play]);
  return (
    <>
      <div className={"history-list " + mode.toLowerCase()}>
        {mode === "Cards"
          ? rows.map((play) => <PlayCard key={play.uuid} play={play} />)
          : mode === "Timeline"
            ? days.map((plays) => (
                <section key={plays[0].uuid} className="day">
                  <DayHeader plays={plays} />
                  {plays.map((play) => (
                    <PlayRow key={play.uuid} play={play} />
                  ))}
                </section>
              ))
            : rows.map((play) => (
                <PlayRow key={play.uuid} play={play} dated />
              ))}
      </div>
      {pager}
    </>
  );
}
