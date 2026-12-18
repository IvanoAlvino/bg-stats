import type { ReportState } from "@/domain/templates";
import type { Goals } from "../goals/use-goals";
import type { Correction } from "@/domain/sessions";
import { createContext, useContext, type ReactNode } from "react";
import {
  ArrowDownUp,
  ChevronLeft,
  ChevronRight,
  Search,
  Star,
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
        {rows.map((play, i) => (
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
        ))}
      </div>
      {pager}
    </>
  );
}
