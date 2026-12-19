import dynamic from "next/dynamic";
import { useState } from "react";
import {
  ArrowRight,
  Boxes,
  CalendarDays,
  Clock3,
  Dices,
  Hourglass,
  Info,
  MapPin,
  Medal,
  Puzzle,
  Star,
  TrendingUp,
  UsersRound,
} from "lucide-react";
import { byFrequency, type Play } from "@/domain/preview";
import {
  dateText,
  keyFor,
  matchesPlay,
  numberText,
  type Preferences,
} from "@/domain/workspace";
import {
  type Metric,
  type Widget,
  comparedKinds,
  inPeriod,
  metrics,
  periodPhrase,
  titles,
} from "@/domain/layout";
import { shiftDay, utilization } from "@/domain/analytics";
import { calendarMode, memories } from "@/domain/activity";
import type { Filters } from "@/domain/workspace";
import { Art } from "../art";
import { GameList, Plays, Spark } from "./rows";
import type { BoardProps, Population } from "./index";

const Trend = dynamic(() => import("../trend"), {
  ssr: false,
  loading: () => (
    <div className="trend" role="status">
      Loading chart…
    </div>
  ),
});
const icons = {
  plays: Dices,
  games: Boxes,
  minutes: Clock3,
  winRate: Medal,
  hIndex: TrendingUp,
  first: Star,
  mean: Hourglass,
  days: CalendarDays,
  players: UsersRound,
  expansions: Puzzle,
};
const colors = {
  plays: "#9885ff",
  games: "#43cebf",
  minutes: "#f5ad60",
  winRate: "#64a4ff",
  hIndex: "#bc88ef",
  first: "#f1967f",
  mean: "#4cc8af",
  days: "#60b2ff",
  players: "#64a4ff",
  expansions: "#43cebf",
};
type TileProps = { widget: Widget; population: Population; board: BoardProps };
function valueText(key: Metric, n: number | null, p: Preferences) {
  if (n === null) return "—";
  const display = (v: number) => numberText(Math.round(v * 10) / 10, p);
  if (key === "minutes")
    return (
      (n >= 60 ? display(Math.floor(n / 60)) + "h " : "") +
      (n % 60 || !n ? display(n % 60) + "m" : "")
    );
  if (key === "mean") return display(n) + " min";
  return display(n) + (key === "winRate" ? "%" : "");
}
// Where a card goes when it is selected: the page that answers its question,
// with the card's filters. A list of plays only when no page does.
function follow(
  board: BoardProps,
  key: Metric,
  title: string,
  rows: Play[],
  filters: Filters,
) {
  const library = { section: "Library", sort: "Most played" };
  if (key === "games") board.show("Games", filters, library, "Played");
  else if (key === "first") board.show("Games", filters, library, "New");
  else if (key === "players")
    board.show("Players", filters, { section: "Directory" });
  else if (key === "days")
    board.show("Plays", filters, {
      section: "Calendar",
      calendar: calendarMode(filters.period, filters),
    });
  else board.inspect(title, rows, filters);
}
function Figure({
  widget: w,
  population: s,
  board,
  keyName: k,
}: TileProps & { keyName: Metric }) {
  const { prefs } = board;
  const { value, note, rows } = s.metrics[k];
  const prev = s.previous?.metrics[k];
  const Icon = icons[k],
    color = colors[k],
    name = w.title || titles[k];
  const points =
    k === "plays" || k === "games" || k === "minutes" || k === "players"
      ? s.series.values.map((v) => v[k])
      : [];
  const compared = !!(prev && s.previous && comparedKinds.includes(k));
  const figure = (
    <>
      <span className="metric-name">
        <span style={{ color, backgroundColor: color + "1c" }}>
          <Icon size={18} />
        </span>
        {name}
      </span>
      <span className="number">
        <b className={compared ? "current-value" : undefined}>
          {valueText(k, value, prefs)}
        </b>
        {points.length > 1 && <Spark color={color} points={points} />}
      </span>
      <small>{note}</small>
    </>
  );
  return (
    <>
      {k === "hIndex" && (
        <span className="metric-info">
          <button aria-label="About H-index" aria-describedby="h-index-tip">
            <Info size={15} />
          </button>
          <span role="tooltip" id="h-index-tip">
            Your H-index is the largest number h for which you played h
            different games at least h times each. Example: an H-index of 5
            means 5 games with 5 or more plays each.
          </span>
        </span>
      )}
      {compared ? (
        // With a comparison the figure is for two periods, so only the
        // period rows below it open a page.
        <div className="figure">{figure}</div>
      ) : (
        <button
          className="figure"
          disabled={!rows.length}
          onClick={() => follow(board, k, name, rows, s.filters)}
        >
          {figure}
        </button>
      )}
      {k === "winRate" && value !== null && (
        <button
          className="link baseline"
          onClick={() => board.insights(s.filters)}
        >
          Win rates by game <ArrowRight />
        </button>
      )}
      {compared && (
        <Compared
          name={name}
          population={s}
          board={board}
          now={{ ...s.metrics[k], text: unitText(k, value ?? 0, prefs) }}
          then={{
            ...prev!,
            text: unitText(k, prev!.value ?? 0, prefs),
          }}
          points={k === "winRate"}
          size={(n) => unitText(k, n, prefs)}
          pick={(title, rows, filters) =>
            follow(board, k, title, rows, filters)
          }
        />
      )}
    </>
  );
}
const units: Partial<Record<Metric, [string, string]>> = {
  plays: ["play", "plays"],
  games: ["game", "games"],
  days: ["active day", "active days"],
  players: ["player", "players"],
  expansions: ["expansion use", "expansion uses"],
  first: ["new game", "new games"],
};
// A value with its unit in words, e.g. "3 plays".
function unitText(key: Metric, n: number, p: Preferences) {
  const unit = units[key];
  const text = valueText(key, n, p);
  return unit ? text + " " + unit[n === 1 ? 0 : 1] : text;
}
// "Previous week" reads as "previous week" inside a sentence. Month names
// and years keep their capital letter.
const inSentence = (name: string) =>
  /^(Previous|Same|Period|Selected|Yesterday|Today|This|Last) /.test(name + " ")
    ? name[0].toLowerCase() + name.slice(1)
    : name;
type Side = { value: number | null; rows: Play[]; note: string; text: string };
function Compared({
  name,
  population: s,
  board,
  now,
  then,
  points,
  size,
  extra = "",
  pick = board.inspect,
}: {
  name: string;
  population: Population;
  board: BoardProps;
  now: Side;
  then: Side;
  /** The values are percentages: write the change in percentage points. */
  points?: boolean;
  /** The change with its unit, e.g. "3 plays". */
  size: (n: number) => string;
  /** More words after the change, e.g. " (2 more titles played)". */
  extra?: string;
  /** Opens the page for one period. */
  pick?: (title: string, rows: Play[], filters: Filters) => void;
}) {
  const { prefs } = board;
  const { names } = s;
  const max = Math.max(now.value ?? 0, then.value ?? 0);
  const row = (
    tone: "now" | "then",
    label: string,
    range: string,
    m: Side,
    filters: typeof s.filters,
  ) => (
    <button
      className={"compare-row " + tone}
      title={label + " · " + range + " · " + m.note}
      disabled={!m.rows.length}
      onClick={() => pick(name + " · " + label, m.rows, filters)}
    >
      <i aria-hidden />
      <span className="period-name">{label}</span>
      <b>{m.value === null ? "—" : m.text}</b>
      <span className="bar" aria-hidden>
        <span
          style={{
            width:
              max && m.value ? Math.max(3, (100 * m.value) / max) + "%" : 0,
          }}
        />
      </span>
    </button>
  );
  const other = inSentence(names.then);
  let change: React.ReactNode,
    tone = "flat";
  if (now.value === null || then.value === null)
    change = "No data for " + other + " to compare";
  else {
    const diff = now.value - then.value;
    if (Math.abs(diff) < 0.05) change = "No change compared with " + other;
    else {
      tone = diff > 0 ? "gain" : "decline";
      const amount = points
        ? numberText(Math.round(Math.abs(diff) * 10) / 10, prefs) +
          " percentage points"
        : size(Math.abs(diff));
      const sign = diff > 0 ? "+" : "−";
      const percent =
        !points && then.value
          ? " (" +
            sign +
            numberText(Math.round((100 * Math.abs(diff)) / then.value), prefs) +
            "%)"
          : "";
      change = (
        <>
          <span aria-hidden>{diff > 0 ? "▲" : "▼"}</span> {sign}
          {amount}
          {then.value || points
            ? " compared with " + other + percent
            : "; none in " + other}
          {extra}
        </>
      );
    }
  }
  return (
    <div className="compare-rows">
      {row("now", names.now, s.currentRange, now, s.filters)}
      {row("then", names.then, s.range, then, {
        ...s.filters,
        period: "Custom",
        ...s.previous!.bounds,
      })}
      <p className={"compare-change " + tone}>{change}</p>
    </div>
  );
}
function Activity({ widget: w, population: s, board }: TileProps) {
  const [hours, setHours] = useState(false);
  const { groups, values, labels } = s.series;
  const points = values.map((v) =>
    hours
      ? v.plays && !v.minutes
        ? null
        : Number((v.minutes / 60).toFixed(2))
      : v.plays,
  );
  const name = w.title || titles[w.kind];
  const before = s.previous?.series;
  // The compared period is drawn by position: day 1 against day 1.
  const compare = before && {
    name: s.names.then,
    labels: labels.map((_, i) => before.labels[i] ?? ""),
    points: labels.map((_, i) => {
      const v = before.values[i];
      if (!v)
        return i < before.labels.length || !before.labels.length ? 0 : null;
      return hours
        ? v.plays && !v.minutes
          ? null
          : Number((v.minutes / 60).toFixed(2))
        : v.plays;
    }),
  };
  function pick(i: number) {
    const group = groups[i]?.filter((p) => !hours || p.minutes > 0);
    if (group?.length)
      board.inspect(name + " · " + labels[i], group, s.filters);
  }
  return (
    <>
      <div className="heading">
        <h2>{name}</h2>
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
      {!s.rows.length || (hours && s.metrics.minutes.value === null) ? (
        <p>{s.rows.length ? "No recorded durations." : "No matching plays."}</p>
      ) : (
        <>
          {compare && (
            <div className="legend compare-legend">
              <span className="now">
                <i />
                {s.names.now}
              </span>
              <span className="then">
                <i />
                {s.names.then}
              </span>
            </div>
          )}
          <div className="legend">
            {!compare && <i />}
            {hours
              ? "Hours played · " +
                s.metrics.minutes.note[0].toLowerCase() +
                s.metrics.minutes.note.slice(1)
              : "Number of plays"}
          </div>
          <Trend
            labels={labels}
            points={points}
            unit={hours ? "Hours" : "Plays"}
            name={compare ? s.names.now : undefined}
            compare={compare}
            light={board.prefs.theme === "light"}
            pick={pick}
          />
        </>
      )}
    </>
  );
}

function Calendar({ widget: w, board, population: s }: TileProps) {
  const { prefs, inspect } = board;
  const [focus, setFocus] = useState<string>();
  const end = s.bounds.end || s.rows[0]?.date || board.today;
  const start = [
    s.bounds.start || s.rows.at(-1)?.date || end,
    shiftDay(end, -365),
  ]
    .sort()
    .at(-1)!;
  const byDate = new Map<string, Play[]>();
  for (const p of s.rows)
    if (p.date >= start) {
      if (!byDate.has(p.date)) byDate.set(p.date, []);
      byDate.get(p.date)!.push(p);
    }
  const days = Array.from(
    {
      length: Math.round((Date.parse(end) - Date.parse(start)) / 86400000) + 1,
    },
    (_, i) => shiftDay(start, i),
  );
  const first =
    (new Date(start + "T12:00Z").getUTCDay() +
      (prefs.weekStart === "Monday" ? 6 : 0)) %
    7;
  const active = focus && byDate.has(focus) ? focus : undefined;
  const filled = days.filter((day) => byDate.has(day));
  function step(event: React.KeyboardEvent<HTMLButtonElement>, day: string) {
    const index = filled.indexOf(day);
    const to = (
      {
        ArrowLeft: index - 1,
        ArrowRight: index + 1,
        ArrowDown: index + 1,
        ArrowUp: index - 1,
        Home: 0,
        End: filled.length - 1,
      } as Record<string, number>
    )[event.key];
    if (typeof to !== "number") return;
    event.preventDefault();
    event.currentTarget.parentElement
      ?.querySelectorAll<HTMLButtonElement>("button:enabled")
      [to]?.focus();
  }
  const weekdays = prefs.weekStart === "Monday" ? "MTWTFSS" : "SMTWTFS";
  const max = Math.max(1, ...Array.from(byDate.values(), (v) => v.length));
  const description = (d: string) => {
    const n = byDate.get(d)?.length ?? 0;
    return (
      dateText(d, prefs) +
      " · " +
      numberText(n, prefs) +
      (n === 1 ? " play" : " plays")
    );
  };
  return (
    <>
      <div className="heading">
        <h2>{w.title || titles.calendar}</h2>
        <small>
          {dateText(start, prefs)} – {dateText(end, prefs)}
        </small>
      </div>
      <div className="calendar-scroll">
        <div
          className="heat"
          style={{
            gridTemplateColumns:
              "22px repeat(" +
              Math.ceil((first + days.length) / 7) +
              ",minmax(12px,1fr))",
          }}
        >
          {Array.from(weekdays, (v, i) => (
            <small key={i}>{v}</small>
          ))}
          {Array.from({ length: first }, (_, i) => (
            <span key={i} />
          ))}
          {days.map((day) => {
            const group = byDate.get(day);
            return (
              <button
                key={day}
                tabIndex={day === (active ?? filled[0]) ? 0 : -1}
                onKeyDown={(e) => step(e, day)}
                disabled={!group}
                style={
                  group
                    ? {
                        background: "var(--accent)",
                        opacity: 0.35 + (0.65 * group.length) / max,
                      }
                    : undefined
                }
                title={description(day)}
                aria-label={description(day)}
                onFocus={() => setFocus(day)}
                onMouseEnter={() => setFocus(day)}
                onClick={() =>
                  group && inspect(description(day), group, s.filters)
                }
              />
            );
          })}
        </div>
      </div>
      <small>
        {active
          ? description(active)
          : byDate.size +
            (byDate.size === 1 ? " active day" : " active days") +
            " · Stronger color means more plays"}
      </small>
    </>
  );
}

function UsageCompared({
  population: s,
  board,
}: {
  population: Population;
  board: BoardProps;
}) {
  const side = (plays: Play[]): Side & { used: number } => {
    const u = utilization(board.items.games, plays, s.filters.games, keyFor);
    const percent = Math.round((100 * u.used.size) / u.owned.length);
    return {
      value: percent,
      rows: u.rows,
      note: u.used.size + " of " + u.owned.length + " owned titles played",
      text:
        percent +
        "% · " +
        u.used.size +
        " of " +
        u.owned.length +
        (u.owned.length === 1 ? " title" : " titles"),
      used: u.used.size,
    };
  };
  const now = side(s.rows),
    then = side(s.previous!.rows);
  const more = now.used - then.used;
  return (
    <Compared
      name={titles.usage}
      population={s}
      board={board}
      now={now}
      then={then}
      points
      size={String}
      extra={
        more
          ? " (" +
            Math.abs(more) +
            (more > 0 ? " more " : " fewer ") +
            (Math.abs(more) === 1 ? "title" : "titles") +
            " played)"
          : ""
      }
    />
  );
}
// Plays on today's month and day in earlier years. The period filter does
// not apply; the other filters do.
function OnThisDay({ widget: w, population: s, board }: TileProps) {
  const { prefs, open, today } = board;
  const source = board.all.filter((p) =>
    matchesPlay(p, s.filters, { start: "", end: "" }),
  );
  const { plays, anniversaries } = memories(source, today);
  const first = new Set(anniversaries);
  const year = Number(today.slice(0, 4));
  return (
    <>
      <div className="heading">
        <h2>{w.title || titles.today}</h2>
        <small>{dayMonth(today)}</small>
      </div>
      {!plays.length ? (
        <p>No plays on this day in earlier years.</p>
      ) : (
        <div className="frequent">
          {plays.slice(0, w.limit).map((p) => {
            const ago = year - Number(p.date.slice(0, 4));
            return (
              <button
                key={p.uuid}
                title={dateText(p.date, prefs)}
                onClick={() => open({ kind: "play", play: p }, s.filters)}
              >
                <Art game={p.game} />
                <span>
                  {p.game.name}
                  {first.has(p) && <small className="tag">First play</small>}
                </span>
                {ago === 1 ? "1 year ago" : ago + " years ago"}
              </button>
            );
          })}
        </div>
      )}
    </>
  );
}
// "2026-12-18" → "18 December".
const dayMonth = (day: string) =>
  new Date(day + "T12:00Z").toLocaleDateString("en-GB", {
    day: "numeric",
    month: "long",
    timeZone: "UTC",
  });
function Collection({ widget: w, population: s, board }: TileProps) {
  const { owned, used, rows } = utilization(
    board.items.games,
    s.rows,
    s.filters.games,
    keyFor,
  );
  const usage = (
    <>
      <b>{Math.round((100 * used.size) / owned.length)}%</b>
      <span>
        {used.size} of {owned.length} owned{" "}
        {owned.length === 1 ? "title" : "titles"} played{" "}
        {periodPhrase(s.filters.period, s.bounds, (d) =>
          dateText(d, board.prefs),
        )}
      </span>
      <span className="track">
        <span style={{ width: (100 * used.size) / owned.length + "%" }} />
      </span>
    </>
  );
  return (
    <>
      <h2>{w.title || titles.usage}</h2>
      {owned.length ? (
        s.previous ? (
          // With a comparison only the period rows below open a page.
          <div className="usage">{usage}</div>
        ) : (
          <button
            className="usage"
            disabled={!rows.length}
            onClick={() => board.inspect(titles.usage, rows, s.filters)}
          >
            {usage}
          </button>
        )
      ) : (
        <p>No owned titles in this selection.</p>
      )}
      {!!owned.length && s.previous && (
        <UsageCompared population={s} board={board} />
      )}
      <button className="link mt-3" onClick={() => board.collection(s.filters)}>
        More collection statistics <ArrowRight />
      </button>
    </>
  );
}
export function Tile(props: TileProps) {
  const { widget: w, population: s, board } = props;
  const { prefs, inspect, open } = board;
  const name = w.title || titles[w.kind];
  const { rows } = s;
  if (w.kind in metrics)
    return <Figure {...props} keyName={w.kind as Metric} />;
  if (w.kind === "goals") {
    const current = board.goals.current.filter(
      (g) => g.end >= board.goals.asOf,
    );
    return (
      <>
        <div className="heading">
          <h2>{name}</h2>
          <button className="link" onClick={() => board.showGoals()}>
            View goals <ArrowRight />
          </button>
        </div>
        {!board.goals.state ? (
          <p>Goals unavailable. Reload to try again.</p>
        ) : !current.length ? (
          <p>Create a challenge in Goals to track your progress here.</p>
        ) : (
          <>
            <div className="pace-list">
              {current.slice(0, w.limit).map((g) => (
                <button
                  key={g.goal.id}
                  onClick={() => board.showGoals(g.goal.id)}
                >
                  <span>{g.goal.name}</span>
                  <small>
                    {g.status} · {g.percent}%
                  </small>
                  <progress
                    max={g.target}
                    value={Math.min(g.count, g.target)}
                    aria-label={g.goal.name}
                  />
                </button>
              ))}
            </div>
          </>
        )}
      </>
    );
  }
  if (w.kind === "trend") return <Activity {...props} />;
  if (w.kind === "calendar") return <Calendar {...props} />;
  if (w.kind === "usage") return <Collection {...props} />;
  if (w.kind === "today") return <OnThisDay {...props} />;
  const personal =
    w.kind !== "highlights"
      ? []
      : rows.filter((p) =>
          p.players.some((r) => r.id === board.library.me?.id),
        );
  const longest = personal
    .filter((p) => p.minutes)
    .sort((a, b) => b.minutes - a.minutes)[0];
  const days = new Map<string, Play[]>();
  if (w.kind === "highlights")
    for (const p of personal) {
      if (!days.has(p.date)) days.set(p.date, []);
      days.get(p.date)!.push(p);
    }
  const busiest = [...days.values()].sort((a, b) => b.length - a.length)[0];
  const who = w.kind === "people";
  const ranked =
    who || w.kind === "places"
      ? byFrequency(rows, (p) =>
          who
            ? p.players.filter((v) => !v.anonymous)
            : p.place
              ? [p.place]
              : [],
        )
      : [];
  const supporting =
    w.kind === "highlights"
      ? personal
      : who
        ? s.metrics.players.rows
        : w.kind === "places"
          ? rows.filter((p) => p.place)
          : rows;
  return (
    <>
      <div className="heading">
        <h2>{name}</h2>
        {!!supporting.length &&
          w.kind !== "highlights" &&
          w.kind !== "places" &&
          w.kind !== "people" && (
            <button
              className="link"
              onClick={() => inspect(name, supporting, s.filters)}
            >
              View plays <ArrowRight />
            </button>
          )}
      </div>
      {!supporting.length ? (
        <p>
          {w.kind === "highlights" && !board.library.me
            ? "No personal profile."
            : "No matching plays."}
        </p>
      ) : w.kind === "top" ? (
        <GameList
          prefs={prefs}
          plays={rows}
          limit={w.limit}
          compare={s.previous && { plays: s.previous.rows, name: s.names.then }}
          choose={(game) => open({ kind: "games", item: game }, s.filters)}
        />
      ) : w.kind === "recent" ? (
        <Plays
          prefs={prefs}
          plays={rows.slice(0, w.limit)}
          select={(play) => open({ kind: "play", play }, s.filters)}
        />
      ) : w.kind === "strip" ? (
        <div className="cover-strip">
          {[...new Map(rows.map((p) => [p.game.id, p.game])).values()]
            .slice(0, w.limit)
            .map((game) => (
              <button
                key={game.id}
                onClick={() => open({ kind: "games", item: game }, s.filters)}
              >
                <Art game={game} />
                <strong>{game.name}</strong>
              </button>
            ))}
        </div>
      ) : w.kind === "highlights" ? (
        <div className="frequent">
          {busiest && (
            <button onClick={() => inspect("Busiest day", busiest, s.filters)}>
              <span>Busiest day · {dateText(busiest[0].date, prefs)}</span>
              {busiest.length} {busiest.length === 1 ? "play" : "plays"}
            </button>
          )}
          {longest && (
            <button
              onClick={() => open({ kind: "play", play: longest }, s.filters)}
            >
              <span>Longest · {longest.game.name}</span>
              {valueText("minutes", longest.minutes, prefs)}
            </button>
          )}
        </div>
      ) : (
        <div className="frequent">
          {ranked.slice(0, w.limit).map(({ item, count }) => (
            <button
              key={item.id}
              onClick={() =>
                open({ kind: who ? "players" : "locations", item }, s.filters)
              }
            >
              {who ? (
                <i className="avatar">{item.name.slice(0, 1)}</i>
              ) : (
                <MapPin size={16} />
              )}
              <span>{item.name}</span>
              {count} {count === 1 ? "play" : "plays"}
            </button>
          ))}
        </div>
      )}
    </>
  );
}
