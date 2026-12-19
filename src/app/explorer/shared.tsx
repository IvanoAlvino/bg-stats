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
  return (words.length > 1 ? words[0][0] + words[1][0] : name.slice(0, 2))
    .toUpperCase();
}
/** A stable avatar color per player, so a person looks the same on all cards. */
const avatarTones = 6;
const toneOf = (p: Player) => (p.id * 7 + 3) % avatarTones;
const weekday = (day: string) =>
  new Date(day.slice(0, 10) + "T12:00Z").toLocaleDateString("en-GB", {
    weekday: "short",
    timeZone: "UTC",
  });

/** The result line: who won, or how a cooperative play ended. */
function Outcome({ play }: { play: Play }) {
  const { library } = useExplorer();
  const names = play.winners.map((p) =>
    library.me?.id === p.id ? "You" : p.name,
  );
  if (play.coop)
    return (
      <span className={"play-tile-outcome" + (names.length ? " won" : "")}>
        <Users size={14} aria-hidden />
        {names.length ? "Won together" : "Lost together"}
      </span>
    );
  if (!names.length)
    return <span className="play-tile-outcome none">No winner recorded</span>;
  const top = play.results?.find((r) => r.winner && r.score?.trim());
  return (
    <span className="play-tile-outcome won">
      <Trophy size={14} aria-hidden />
      <b>{names.join(", ")}</b>
      {top && play.winners.length === 1 && <em>{top.score}</em>}
    </span>
  );
}

/** One play as a card: the cover on a blurred backdrop, then the result. */
function PlayCard({ play }: { play: Play }) {
  const { open, prefs, library } = useExplorer();
  const shown = play.players.slice(0, 4);
  const more = play.players.length - shown.length;
  const first = play.results?.some((r) => r.first);
  const expansions = play.expansions?.length ?? 0;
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
        <span className="play-tile-badges">
          {first && (
            <span className="play-tile-badge first">
              <Sparkles size={12} aria-hidden /> First play
            </span>
          )}
          {play.hasNotes && (
            <span className="play-tile-badge" title="Has notes">
              <NotebookPen size={12} aria-label="Has notes" />
            </span>
          )}
          {play.ignored && <span className="play-tile-badge">Ignored</span>}
        </span>
      </span>
      <span className="play-tile-body">
        <strong>{play.game.name}</strong>
        <small>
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
        <Outcome play={play} />
      </span>
      <span className="play-tile-foot">
        <span
          className="play-tile-people"
          title={play.players.map((p) => p.name).join(", ")}
        >
          {shown.map((p) => (
            <i
              key={p.id}
              className={
                "tone-" +
                toneOf(p) +
                (play.winners.some((w) => w.id === p.id) ? " winner" : "") +
                (library.me?.id === p.id ? " me" : "")
              }
            >
              {initials(p.name)}
            </i>
          ))}
          {more > 0 && <i className="more">+{more}</i>}
          <span className="sr-only">
            {play.players.length}{" "}
            {play.players.length === 1 ? "player" : "players"}
          </span>
        </span>
        {!!play.minutes && (
          <span className="play-tile-time">
            <Clock3 size={13} aria-hidden />
            {duration(play.minutes)}
          </span>
        )}
      </span>
    </button>
  );
}

export function HistoryList({
  items,
  mode = "Table",
}: {
  items: Play[];
  mode?: string;
}) {
  const { open, prefs } = useExplorer();
  const { rows, pager } = usePage(items, 20);
  if (!items.length) return <NoRows>No matching plays.</NoRows>;
  return (
    <>
      <div className={"history-list " + mode.toLowerCase()}>
        {rows.map((play, i) =>
          mode === "Cards" ? (
            <PlayCard key={play.uuid} play={play} />
          ) : (
          <div key={play.uuid}>
            {mode === "Timeline" && play.date !== rows[i - 1]?.date && (
              <h3>{dateText(play.date, prefs)}</h3>
            )}
            <button onClick={() => open({ kind: "play", play })}>
              <Art game={play.game} />
              <span>
                <strong>{play.game.name}</strong>
                <small>
                  {[
                    play.place?.name,
                    play.expansions?.length
                      ? play.expansions.length +
                        " expansion" +
                        (play.expansions.length === 1 ? "" : "s")
                      : "",
                    play.ignored ? "Ignored" : "",
                    play.hasNotes ? "Notes" : "",
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </small>
              </span>
              {mode === "Timeline" ? (
                <span>{duration(play.minutes)}</span>
              ) : (
                <span>
                  {dateText(play.date, prefs)}
                  <small>{duration(play.minutes)}</small>
                </span>
              )}
              <span>
                {play.players.length}{" "}
                {play.players.length === 1 ? "player" : "players"}
                <small>{play.players.map((p) => p.name).join(", ")}</small>
              </span>
              <span>
                {play.coop ? "Cooperative" : play.teams ? "Teams" : "Winners"}
                <small>
                  {play.winners.map((p) => p.name).join(", ") || "—"}
                </small>
              </span>
              <ChevronRight size={16} />
            </button>
          </div>
          ),
        )}
      </div>
      {pager}
    </>
  );
}
