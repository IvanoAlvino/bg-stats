import { ownChange, useOffline } from "../offline";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { LayoutGrid, Pencil, Pin, ArrowLeftRight } from "lucide-react";
import type { Page, Target, View } from "../use-navigation";
import type { LibraryTab } from "@/domain/explorer";
import type { Library, Play } from "@/domain/preview";
import { series } from "@/domain/preview";
import {
  type Preferences,
  type Filters,
  type Catalog,
  dateBounds,
  dateText,
  matchesPlay,
  chips,
  dimensions,
  keyFor,
} from "@/domain/workspace";
import {
  compareLabel,
  compareOptions,
  comparedKinds,
  periodNames,
  phoneSpans,
  titles,
  currentLayout,
  effectiveFilters,
  initialDashboard,
  type Snapshot,
  type DashboardData,
  type Compare,
  type Size,
} from "@/domain/layout";
import {
  comparisonBounds,
  firstPlays,
  inProgress,
  measures,
} from "@/domain/analytics";
import { phoneQuery, useMobileShell } from "../ui/use-phone";
import { Editor } from "./editor";
import { Tile } from "./tiles";

export type BoardProps = {
  state: Snapshot | null;
  commit: (s: Snapshot) => void;
  scope: "local" | "sample" | "saved";
  library: Library;
  all: Play[];
  filters: Filters;
  items: Catalog;
  prefs: Preferences;
  years: string[];
  today: string;
  open: (target: Target, filters?: Filters) => void;
  collection: (filters: Filters) => void;
  insights: (filters: Filters) => void;
  inspect: (title: string, rows: Play[], filters: Filters) => void;
  /** Opens a page with these filters, e.g. a tab of the game library. */
  show: (
    page: Page,
    filters: Filters,
    view?: Partial<View>,
    tab?: LibraryTab,
  ) => void;
  clear: () => void;
};
function useSize() {
  const [size, setSize] = useState<Size>("desktop");
  useEffect(() => {
    const check = () =>
      setSize(
        window.matchMedia(phoneQuery).matches
          ? "phone"
          : window.innerWidth <= 1080
            ? "tablet"
            : "desktop",
      );
    check();
    window.addEventListener("resize", check);
    return () => window.removeEventListener("resize", check);
  }, []);
  return size;
}
function population(
  props: BoardProps,
  filters: Filters,
  first: Set<Play>,
  comparison: Compare,
) {
  const { prefs, today, all, library } = props;
  const bounds = dateBounds(filters, today, prefs.weekStart);
  const rows = all.filter((p) => matchesPlay(p, filters, bounds));
  const prev = comparisonBounds(bounds, filters.period, comparison, today);
  // A year in progress shows the days to date, as its baseline does.
  const shown = inProgress(bounds, filters.period, today)
    ? { ...bounds, end: today }
    : bounds;
  const previous = prev ? all.filter((p) => matchesPlay(p, filters, prev)) : [];
  const span = (b?: { start?: string; end?: string }) =>
    b?.start && b.end
      ? dateText(b.start, prefs) + " – " + dateText(b.end, prefs)
      : "";
  const range = span(prev);
  return {
    filters,
    bounds,
    rows,
    metrics: measures(rows, library.me, first),
    series: series(rows, bounds),
    comparison,
    range,
    currentRange: span(shown),
    names: periodNames(filters.period, comparison, bounds, prev),
    previous: prev
      ? {
          bounds: prev,
          rows: previous,
          metrics: measures(previous, library.me, first),
          series: series(previous, prev),
        }
      : undefined,
  };
}
export type Population = ReturnType<typeof population>;

export function Board(props: BoardProps) {
  const { scope, commit, state, items, prefs, all, filters, library, today } =
    props;
  const { data, revision } = state ?? initialDashboard();
  const layout = currentLayout(data);
  const size = useSize();
  const [editing, setEditing] = useState(false);
  // The place for buttons in the page header. It exists after the first
  // render in the browser.
  const [actions, setActions] = useState<HTMLElement | null>(null);
  const shell = useMobileShell();
  useEffect(
    () =>
      setActions(
        document.getElementById(shell ? "bar-actions" : "page-actions"),
      ),
    [shell],
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  async function save(next: DashboardData) {
    if (scope === "local") {
      commit({ revision: revision + 1, data: next });
      return true;
    }
    setSaving(true);
    setError("");
    try {
      const response = await fetch("/api/dashboard", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sample: scope === "sample",
          revision,
          data: next,
        }),
      });
      if (!response.ok) {
        setError(
          response.status === 409
            ? "Another tab changed these layouts. Reload to edit the latest version."
            : response.status === 413
              ? "Layout data is too large. Remove some filters or layouts."
              : "Couldn’t save layouts. Please try again.",
        );
        return false;
      }
      commit(await response.json());
      ownChange();
      return true;
    } catch {
      setError("Couldn’t reach the server. Try again.");
      return false;
    } finally {
      setSaving(false);
    }
  }
  const first = firstPlays(all, library.me);
  const cache = new Map<string, Population>();
  function getPopulation(f: Filters) {
    const key = JSON.stringify(f);
    if (!cache.has(key))
      cache.set(key, population(props, f, first, data.comparison));
    return cache.get(key)!;
  }
  const current = getPopulation(filters);
  const { offline } = useOffline();
  const locked = saving || !state || (offline && scope !== "local");
  // All time has no dates to compare with, so the Compare control is hidden.
  const comparable = !!(current.bounds.start && current.bounds.end);
  const comparing = comparable && data.comparison !== "Off";
  const cards = layout[size]
    .map(({ id, span }) => ({
      span,
      id,
      w: layout.widgets.find((v) => v.id === id)!,
    }))
    .filter(
      ({ w }) => !w.hidden && (!comparing || comparedKinds.includes(w.kind)),
    );
  const spans =
    size === "phone" &&
    phoneSpans(
      cards.map(({ w }) => w.kind),
      comparing,
    );
  return (
    <div className="board">
      {(data.layouts.length > 1 || comparable) && (
        <div className="board-bar">
          {data.layouts.length > 1 && (
            <label>
              <LayoutGrid />
              <select
                aria-label="Dashboard layout"
                value={layout.id}
                disabled={locked}
                onChange={(e) => void save({ ...data, active: e.target.value })}
              >
                {data.layouts.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.name}
                  </option>
                ))}
              </select>
            </label>
          )}
          {comparable && (
            <label>
              <ArrowLeftRight />
              <span>Compare</span>
              <select
                aria-label="Compare"
                disabled={locked}
                value={
                  compareOptions(filters.period).includes(data.comparison)
                    ? data.comparison
                    : "Previous period"
                }
                onChange={(e) =>
                  void save({ ...data, comparison: e.target.value as Compare })
                }
              >
                {compareOptions(filters.period).map((c) => (
                  <option key={c} value={c}>
                    {compareLabel(filters.period, c)}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>
      )}
      {/* The edit button is in the page header, next to Period and Filters. */}
      {actions &&
        createPortal(
          <button
            className="filter-button icon-only"
            aria-label="Edit dashboard"
            title="Edit dashboard"
            disabled={locked}
            onClick={() => {
              setError("");
              setEditing(true);
            }}
          >
            <Pencil size={16} />
          </button>,
          actions,
        )}
      {!state && (
        <p role="alert">
          Saved layouts are unavailable. Showing the default dashboard.{" "}
          <a className="link" href="/?fresh">
            Retry
          </a>
        </p>
      )}
      {error && !editing && <p role="alert">{error}</p>}
      {scope === "local" && (
        <p className="board-note">Layout changes stay in this preview.</p>
      )}
      {comparing && current.range && (
        <div className="compare-bar" role="note">
          <span className="compare-word">Comparing</span>
          <span className="period-chip now">
            <i aria-hidden />
            <b>{current.names.now}</b>
            <small>{current.currentRange}</small>
          </span>
          <span className="compare-word">with</span>
          <span className="period-chip then">
            <i aria-hidden />
            <b>{current.names.then}</b>
            <small>{current.range}</small>
          </span>
          <small className="compare-hidden">
            Cards that have no comparison are hidden until you turn Compare off.
          </small>
        </div>
      )}
      {!current.rows.length && (
        <p className="board-note">
          No matching plays for the global filters.{" "}
          <button className="link" onClick={props.clear}>
            Clear filters
          </button>
        </p>
      )}
      <div className={"board-grid " + size}>
        {cards.map(({ id, span, w }, i) => {
          const pin = w.pin;
          const missing =
            pin &&
            dimensions.some((k) =>
              pin[k].some(
                (ref) => !items[k].some((item) => keyFor(item) === ref),
              ),
            );
          const f = effectiveFilters(filters, pin);
          return (
            <article
              className={"tile tile-" + w.kind}
              key={layout.id + "-" + id}
              style={{ gridColumn: "span " + (spans ? spans[i] : span) }}
            >
              {pin && (
                <div className="pinned">
                  <Pin size={13} />
                  {[
                    pin.period === "All time" || pin.period === "Custom"
                      ? ""
                      : pin.period,
                    ...chips(pin, items, prefs).map((c) => c.label),
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </div>
              )}
              {missing ? (
                <>
                  <h2>{w.title || titles[w.kind]}</h2>
                  <p>
                    A pinned record is missing. Update the widget filters or
                    restore the original record.
                  </p>
                </>
              ) : (
                <Tile widget={w} population={getPopulation(f)} board={props} />
              )}
            </article>
          );
        })}
      </div>
      {editing && (
        <Editor
          {...props}
          initial={data}
          size={size}
          save={save}
          saving={saving}
          error={error}
          close={() => setEditing(false)}
        />
      )}
    </div>
  );
}
