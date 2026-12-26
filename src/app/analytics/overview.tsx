import dynamic from "next/dynamic";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Dices,
  Info,
} from "lucide-react";
import type { Play } from "@/domain/preview";
import {
  anchorLabel,
  bucketUnit,
  buckets,
  gameRows,
  locationShares,
  overviewBounds,
  overviewStats,
  playerRows,
  spans,
  stepAnchor,
  weekdayShares,
  type Bucket,
  type Selection,
  type Share,
  type Span,
} from "@/domain/overview";
import {
  emptyFilters,
  isLight,
  keyFor,
  matchesPlay,
  normalizeSearch,
  numberText,
  type Filters,
} from "@/domain/workspace";
import { duration, LinkTo, Switch, useExplorer } from "../explorer/shared";
import { EmptyState } from "../ui";
import { Spark } from "../board/rows";
import { metricColor, metricIcons } from "../metric-style";
import { DataTable } from "../ui/table";
import { Modal } from "../ui/modal";
import { usePhone } from "../ui/use-phone";
import { Evidence, Meter } from "./shared";

const loading = (className: string) =>
  function Loading() {
    return (
      <div className={className} role="status">
        Loading chart…
      </div>
    );
  };
const Bars = dynamic(() => import("../chart").then((m) => m.Bars), {
  ssr: false,
  loading: loading("trend"),
});
const Pie = dynamic(() => import("../chart").then((m) => m.Pie), {
  ssr: false,
  loading: loading("pie"),
});

// The colors of the slices, in a fixed order that keeps neighbors apart for
// color-blind readers. Dark themes and light themes have their own steps.
const series = {
  dark: [
    "#338ced",
    "#e76624",
    "#00a888",
    "#d28e05",
    "#e24d8b",
    "#0aac23",
    "#9887ef",
    "#eb6263",
  ],
  light: [
    "#257de0",
    "#f47230",
    "#00b894",
    "#f2a600",
    "#ee7fac",
    "#008a17",
    "#6a4ce2",
    "#ec4647",
  ],
};
// Groups that are not one location: the small ones together, and no location.
const neutral = {
  dark: { other: "#8791a8", none: "#4d576d" },
  light: { other: "#8a93a6", none: "#c2c8d6" },
};
const plural = (n: number, word: string) =>
  n + " " + word + (n === 1 ? "" : "s");

function Shares({
  title,
  shares,
  filters,
}: {
  title: string;
  shares: Share[];
  filters: Filters;
}) {
  const { prefs, inspect } = useExplorer();
  const mode = isLight(prefs.theme) ? "light" : "dark";
  // A color belongs to its group, also when another group has no plays.
  const slices = shares
    .map((s, i) => ({
      ...s,
      color: s.kind ? neutral[mode][s.kind] : series[mode][i % 8],
    }))
    .filter((s) => s.plays.length);
  const total = slices.reduce((sum, s) => sum + s.plays.length, 0);
  const show = (i: number) =>
    inspect(title + " · " + slices[i].label, slices[i].plays, filters);
  return (
    <article>
      <h2>{title}</h2>
      <div className="o-share">
        <Pie
          name={title}
          theme={prefs.theme}
          slices={slices.map((s) => ({
            label: s.label,
            value: s.plays.length,
            color: s.color,
          }))}
          pick={show}
        />
        <ul>
          {slices.map((s, i) => (
            <li key={s.label}>
              <button
                title={"Show the plays · " + s.label}
                onClick={() => show(i)}
              >
                <i style={{ background: s.color }} aria-hidden />
                <span>{s.label}</span>
                <b>{numberText(s.plays.length, prefs)}</b>
                <small>{Math.round((s.plays.length / total) * 100)}%</small>
              </button>
            </li>
          ))}
        </ul>
      </div>
    </article>
  );
}

// The six key figures as cards, with the look of the cards on Home: an icon
// in the color of the figure, the value, a small trend line and one caption.
function Figures({
  stats,
  plays,
  filters,
  series,
}: {
  stats: ReturnType<typeof overviewStats>;
  plays: Play[];
  filters: Filters;
  /** The buckets of the chart, for the trend lines. */
  series: Bucket[];
}) {
  const { prefs, inspect } = useExplorer();
  const number = (n: number) => numberText(n, prefs);
  const most = (top?: { name: string; count: number }) =>
    top ? "Most: " + top.name + " · " + plural(top.count, "play") : "—";
  const cards: {
    key: keyof typeof metricIcons;
    name: string;
    value: string;
    note: string;
    points?: number[];
    rows?: Play[];
    info?: string;
  }[] = [
    {
      key: "plays",
      name: "Plays",
      value: number(stats.plays),
      note: "On " + plural(stats.days, "different day"),
      points: series.map((b) => b.plays.length),
      rows: plays,
    },
    {
      key: "locations",
      name: "Locations",
      value: number(stats.locations),
      note: most(stats.topLocation),
    },
    {
      key: "players",
      name: "Players",
      value: number(stats.players),
      note: most(stats.topPlayer),
    },
    {
      key: "hIndex",
      name: "H-index",
      value: number(stats.hIndex),
      note:
        plural(stats.hIndex, "game") +
        " with " +
        stats.hIndex +
        " or more plays each",
      rows: stats.core,
      info:
        "Your H-index is the largest number h for which you played h " +
        "different games at least h times each. Example: an H-index of 5 " +
        "means 5 games with 5 or more plays each.",
    },
    {
      key: "minutes",
      name: "Time",
      value: duration(stats.minutes),
      note: stats.timed.length
        ? "Average " +
          duration(Math.round(stats.minutes / stats.timed.length)) +
          " for each play"
        : "No duration recorded",
      points: series.map((b) => b.minutes),
      rows: stats.timed,
    },
    {
      key: "days",
      name: "Days",
      value: number(stats.days),
      note: plural(stats.plays, "play") + " in total",
      rows: plays,
    },
  ];
  return (
    <div className="o-figures">
      {cards.map((c) => {
        const Icon = metricIcons[c.key],
          color = metricColor(c.key, isLight(prefs.theme));
        const body = (
          <>
            <span className="metric-name">
              <span style={{ color, backgroundColor: color + "1c" }}>
                <Icon size={18} />
              </span>
              {c.name}
            </span>
            <span className="number">
              <b>{c.value}</b>
              {c.points && c.points.length > 1 && (
                <Spark color={color} points={c.points} />
              )}
            </span>
            <small>{c.note}</small>
          </>
        );
        return (
          <article key={c.key}>
            {c.info && (
              <span className="metric-info">
                <button
                  aria-label={"About " + c.name}
                  aria-describedby={"o-tip-" + c.key}
                >
                  <Info size={15} />
                </button>
                <span role="tooltip" id={"o-tip-" + c.key}>
                  {c.info}
                </span>
              </span>
            )}
            {c.rows?.length ? (
              <button
                className="figure"
                title={"Show the plays · " + c.name}
                onClick={() => inspect(c.name, c.rows!, filters)}
              >
                {body}
              </button>
            ) : (
              <div className="figure">{body}</div>
            )}
          </article>
        );
      })}
    </div>
  );
}

function GamesFilter({
  games,
  selected,
  set,
}: {
  games: Play["game"][];
  selected: string[];
  set: (keys: string[]) => void;
}) {
  const [query, setQuery] = useState("");
  const phone = usePhone();
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDetailsElement>(null);
  // A click outside the list or the Escape key closes the list.
  useEffect(() => {
    const close = (event: Event) => {
      if (
        event instanceof KeyboardEvent
          ? event.key === "Escape"
          : !box.current?.contains(event.target as Node)
      )
        box.current?.removeAttribute("open");
    };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", close);
    };
  }, []);
  const term = normalizeSearch(query);
  const shown = games.filter((g) => normalizeSearch(g.name).includes(term));
  const label = (
    <>
      <Dices size={16} aria-hidden />
      Games · {selected.length || "All"}
      <ChevronDown size={15} aria-hidden />
    </>
  );
  const panel = (
    <div className="o-games-panel">
      <input
        type="search"
        aria-label="Find a game"
        placeholder="Find a game"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />
      <ul>
        {shown.map((g) => {
          const key = keyFor(g);
          return (
            <li key={key}>
              <label>
                <input
                  type="checkbox"
                  checked={selected.includes(key)}
                  onChange={(e) =>
                    set(
                      e.target.checked
                        ? [...selected, key]
                        : selected.filter((k) => k !== key),
                    )
                  }
                />
                {g.name}
              </label>
            </li>
          );
        })}
        {!shown.length && <li className="none">No matching games.</li>}
      </ul>
      <div className="o-games-foot">
        <small>
          {selected.length
            ? plural(selected.length, "game") + " selected"
            : "All games"}
        </small>
        <button
          className="link"
          disabled={!selected.length}
          onClick={() => set([])}
        >
          Clear
        </button>
      </div>
    </div>
  );
  if (phone)
    return (
      <>
        <button
          className="filter-button"
          aria-haspopup="dialog"
          onClick={() => setOpen(true)}
        >
          {label}
        </button>
        {open && (
          <Modal title="Games" close={() => setOpen(false)}>
            {panel}
          </Modal>
        )}
      </>
    );
  return (
    <details className="o-games" ref={box}>
      <summary>{label}</summary>
      {panel}
    </details>
  );
}

export default function Overview() {
  const { all, today, prefs, view, update, inspect, library } = useExplorer();
  const selection: Selection = view.overview ?? {
    span: "Month",
    anchor: today,
    games: [],
  };
  const change = (patch: Partial<Selection>) =>
    update({ overview: { ...selection, ...patch } });
  const active = useMemo(() => all.filter((p) => !p.ignored), [all]);
  const games = useMemo(
    () =>
      [...new Map(active.map((p) => [keyFor(p.game), p.game])).values()].sort(
        (a, b) => a.name.localeCompare(b.name, "en"),
      ),
    [active],
  );
  // The plays are in order of date, newest first.
  const first = active.at(-1)?.date.slice(0, 10) ?? today;
  const { span } = selection;
  const anchor = selection.anchor ?? today;
  const bounds = overviewBounds(selection, today);
  const valid =
    span !== "Custom" ||
    (!!bounds.start && !!bounds.end && bounds.start <= bounds.end);
  // The same selection as header filters, for the list of plays that opens
  // from a figure.
  const filters: Filters = {
    ...emptyFilters(),
    ...(span === "All"
      ? {}
      : { period: "Custom", start: bounds.start, end: bounds.end }),
    games: selection.games,
  };
  const plays = useMemo(
    () => (valid ? active.filter((p) => matchesPlay(p, filters, bounds)) : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [active, valid, bounds.start, bounds.end, selection.games],
  );
  function pick(next: Span) {
    if (next === span) return;
    if (next === "Custom")
      // Start from the dates that show now.
      return change({
        span: next,
        start: selection.start || bounds.start || first,
        end: selection.end || bounds.end || today,
      });
    change({ span: next });
  }
  const unit = span === "Year" ? "Year" : "Month";
  const at = (day: string) => stepAnchor(day, unit, 0);
  const stats = overviewStats(plays, library.me);
  const chart = selection.chart ?? "Play count";
  const table = selection.table ?? "Games";
  const time = chart === "Time played";
  const bars = buckets(plays, bounds, bucketUnit(span, bounds));
  return (
    <div className="detail-stack analytics overview">
      <div className="o-controls">
        <Switch
          name="Period"
          options={spans}
          selected={span}
          set={(v) => pick(v as Span)}
        />
        {(span === "Month" || span === "Year") && (
          <div className="o-step">
            <button
              aria-label={"Previous " + unit.toLowerCase()}
              disabled={at(anchor) <= at(first)}
              onClick={() => change({ anchor: stepAnchor(anchor, unit, -1) })}
            >
              <ChevronLeft size={18} />
            </button>
            <strong aria-live="polite">{anchorLabel(anchor, span)}</strong>
            <button
              aria-label={"Next " + unit.toLowerCase()}
              disabled={at(anchor) >= at(today)}
              onClick={() => change({ anchor: stepAnchor(anchor, unit, 1) })}
            >
              <ChevronRight size={18} />
            </button>
          </div>
        )}
        {span === "Custom" && (
          <div className="o-dates">
            {(["start", "end"] as const).map((k) => (
              <label key={k}>
                {k === "start" ? "From" : "Through"}
                <input
                  type="date"
                  value={selection[k] ?? ""}
                  onChange={(e) => change({ [k]: e.target.value })}
                />
              </label>
            ))}
          </div>
        )}
        <GamesFilter
          games={games}
          selected={selection.games}
          set={(keys) => change({ games: keys })}
        />
      </div>
      {!valid ? (
        <EmptyState title="Select a date range">
          The first date must not be after the last date.
        </EmptyState>
      ) : !plays.length ? (
        <EmptyState title="No plays in this selection">
          Change the period or the games.
        </EmptyState>
      ) : (
        <>
          <Figures
            stats={stats}
            plays={plays}
            filters={filters}
            series={bars}
          />
          <article>
            <div className="a-controls">
              <h2>{table}</h2>
              <Switch
                name="Table"
                options={["Games", "Players"]}
                selected={table}
                set={(v) => change({ table: v })}
              />
            </div>
            {table === "Players" ? (
              <DataTable
                name="Players"
                rows={playerRows(plays)}
                rowKey={(r) => keyFor(r.player)}
                columns={[
                  {
                    label: "Player",
                    sort: (r) => r.player.name,
                    cell: (r) => <LinkTo kind="players" item={r.player} />,
                  },
                  {
                    label: "Plays",
                    sort: (r) => r.plays.length,
                    cell: (r) => (
                      <Evidence
                        title={r.player.name}
                        rows={r.plays}
                        filters={filters}
                      />
                    ),
                  },
                  {
                    label: "Games",
                    sort: (r) => r.games,
                    cell: (r) => r.games,
                  },
                  {
                    label: "Wins",
                    sort: (r) => r.wins,
                    cell: (r) => r.wins ?? "—",
                  },
                  {
                    label: "Win %",
                    sort: (r) => r.rate,
                    cell: (r) =>
                      r.rate === undefined ? "—" : <Meter rate={r.rate} />,
                  },
                  {
                    label: "Time played",
                    sort: (r) => r.minutes,
                    cell: (r) => duration(r.minutes),
                  },
                ]}
              />
            ) : (
              <DataTable
                name="Games"
                rows={gameRows(plays)}
                rowKey={(r) => keyFor(r.game)}
                columns={[
                  {
                    label: "Game",
                    sort: (r) => r.game.name,
                    cell: (r) => <LinkTo kind="games" item={r.game} />,
                  },
                  {
                    label: "Time played",
                    sort: (r) => r.minutes,
                    cell: (r) => duration(r.minutes),
                  },
                  {
                    label: "Plays",
                    sort: (r) => r.plays.length,
                    cell: (r) => (
                      <Evidence
                        title={r.game.name}
                        rows={r.plays}
                        filters={filters}
                      />
                    ),
                  },
                  {
                    label: "Locations",
                    sort: (r) => r.locations,
                    cell: (r) => r.locations,
                  },
                  {
                    label: "Players",
                    sort: (r) => r.players,
                    cell: (r) => r.players,
                  },
                ]}
              />
            )}
            {table === "Players" && (
              <small className="o-note">
                Wins and Win % count the competitive plays with a known result.
              </small>
            )}
          </article>
          <article>
            <div className="a-controls">
              <h2>Activity</h2>
              <Switch
                name="Chart value"
                options={["Play count", "Time played"]}
                selected={chart}
                set={(v) => change({ chart: v })}
              />
            </div>
            <Bars
              name={
                (time ? "Hours played" : "Plays") +
                " by " +
                bucketUnit(span, bounds).toLowerCase()
              }
              theme={prefs.theme}
              bars={bars.map((b) => ({
                label: b.label,
                title: b.title,
                value: time
                  ? Math.round((b.minutes / 60) * 100) / 100
                  : b.plays.length,
                text: time
                  ? duration(b.minutes) === "—"
                    ? "0m"
                    : duration(b.minutes)
                  : plural(b.plays.length, "play"),
              }))}
              pick={(i) => {
                if (bars[i]?.plays.length)
                  inspect(bars[i].title, bars[i].plays, filters);
              }}
            />
            <small className="o-note">
              {time ? "Hours played" : "Number of plays"} for each{" "}
              {bucketUnit(span, bounds).toLowerCase()}. Select a bar to see its
              plays.
            </small>
          </article>
          <div className="o-pair">
            <Shares
              title="Days of week"
              shares={weekdayShares(plays, prefs.weekStart)}
              filters={filters}
            />
            <Shares
              title="Locations"
              shares={locationShares(plays)}
              filters={filters}
            />
          </div>
        </>
      )}
    </div>
  );
}
