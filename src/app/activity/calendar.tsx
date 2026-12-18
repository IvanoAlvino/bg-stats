import { ChevronLeft, ChevronRight } from "lucide-react";
import type { Play } from "@/domain/preview";
import {
  calendarDays,
  days,
  measure,
  months,
  periodStart,
  shift,
  weekday,
} from "@/domain/activity";
import { groupBy } from "@/domain/contests";
import { timeline } from "@/domain/sessions";
import {
  dateText,
  numberText,
  timestamp,
  matchesPlay,
} from "@/domain/workspace";
import { Select, Switch, useExplorer, duration } from "../explorer/shared";
import { Evidence } from "../analytics/shared";
import { Art } from "../art";

function level(value: number, max: number) {
  return value ? Math.max(1, Math.ceil((4 * value) / max)) : 0;
}
function CalendarGrid({
  dates,
  byDay,
  metric,
  max,
  mini = false,
}: {
  dates: string[];
  byDay: Map<string, Play[]>;
  metric: string;
  max: number;
  mini?: boolean;
}) {
  const { prefs, inspect, view, today } = useExplorer();
  const first = prefs.weekStart === "Sunday" ? 0 : 1;
  const offset = (weekday(dates[0]) + 7 - first) % 7;
  return (
    <div className={"activity-grid" + (mini ? " mini" : "")}>
      {days.map((_, i) => (
        <small key={i}>{days[(i + first) % 7].slice(0, mini ? 1 : 3)}</small>
      ))}
      {dates.map((date, i) => {
        const items = byDay.get(date) ?? [],
          value = measure(items, metric);
        const label =
          dateText(date, prefs) +
          " · " +
          (items.length && !value
            ? "Time unknown"
            : value + " " + metric.toLowerCase());
        return (
          <button
            key={date}
            style={i === 0 ? { gridColumnStart: offset + 1 } : undefined}
            className="activity-day"
            data-level={level(value, max)}
            aria-current={date === today ? "date" : undefined}
            aria-label={label}
            title={
              label +
              (items.length
                ? " · " +
                  items
                    .slice(0, 4)
                    .map((p) => p.game.name)
                    .join(", ")
                : "")
            }
            disabled={!items.length}
            onClick={() => inspect(label, items, view.filters)}
          >
            {!mini && (
              <>
                <span>{Number(date.slice(8))}</span>
                {!!items.length && (
                  <>
                    <b>{value || "?"}</b>
                    <div>
                      {items.slice(0, 3).map((p) => (
                        <Art key={p.uuid} game={p.game} />
                      ))}
                      {items.length > 3 && <small>+{items.length - 3}</small>}
                    </div>
                  </>
                )}
              </>
            )}
          </button>
        );
      })}
    </div>
  );
}
function Lifetime({ rows, metric }: { rows: Play[]; metric: string }) {
  const { inspect, view, update } = useExplorer();
  const byMonth = groupBy(rows, (p) => p.date.slice(0, 7));
  const max = [...byMonth.values()].reduce(
    (n, list) => Math.max(n, measure(list, metric)),
    0,
  );
  return (
    <div
      className="table-box"
      role="region"
      aria-label="Monthly activity"
      tabIndex={0}
    >
      <div className="life-grid">
        <span />{" "}
        {months.map((m) => (
          <small key={m}>{m.slice(0, 3)}</small>
        ))}
        {[...new Set(rows.map((p) => p.date.slice(0, 4)))]
          .sort()
          .reverse()
          .map((year) => (
            <div key={year} className="contents">
              <button
                className="link"
                onClick={() =>
                  update({
                    activityDate: year + "-01-01",
                    calendar: "Year",
                    filters: { ...view.filters, period: year },
                  })
                }
              >
                {year}
              </button>
              {months.map((m, i) => {
                const list =
                  byMonth.get(year + "-" + String(i + 1).padStart(2, "0")) ??
                  [];
                const value = measure(list, metric);
                const title =
                  m +
                  " " +
                  year +
                  " · " +
                  (list.length && !value
                    ? "Time unknown"
                    : value + " " + metric.toLowerCase());
                return (
                  <button
                    key={m}
                    className="activity-day"
                    data-level={level(value, max)}
                    disabled={!list.length}
                    onClick={() =>
                      inspect(title, list, {
                        ...view.filters,
                        period: "All time",
                      })
                    }
                    title={title}
                    aria-label={title}
                  >
                    {value || (list.length ? "?" : "–")}
                  </button>
                );
              })}
            </div>
          ))}
      </div>
    </div>
  );
}

export function Calendar() {
  const { plays, all, prefs, view, update, today, bounds } = useExplorer();
  const mode = view.calendar ?? "Month",
    metric = view.activityMetric ?? "Plays";
  const latest = plays[0]?.date ?? (bounds.end || today);
  const anchor = view.activityDate ?? latest;
  const week = prefs.weekStart;
  const lifetime = mode === "Lifetime";
  const start = lifetime ? "" : periodStart(anchor, mode, week);
  const dates = lifetime ? [] : calendarDays(anchor, mode, week);
  const end = dates.at(-1) ?? "";
  const scoped = lifetime
    ? all.filter(
        (p) =>
          !p.ignored && matchesPlay(p, view.filters, { start: "", end: "" }),
      )
    : plays.filter((p) => p.date >= start && p.date <= end);
  const byDay = groupBy(scoped, (p) => p.date);
  const max = [...byDay.values()].reduce(
    (n, list) => Math.max(n, measure(list, metric)),
    0,
  );
  const unknown = scoped.filter((p) => !p.minutes).length;
  const year = anchor.slice(0, 4);
  const title = lifetime
    ? "Lifetime"
    : mode === "Year"
      ? year
      : mode === "Month"
        ? months[Number(anchor.slice(5, 7)) - 1] + " " + year
        : dateText(start, prefs) + " – " + dateText(end, prefs);
  const move = (n: number) => {
    const target = shift(start, n, mode);
    update({
      activityDate:
        bounds.start && target < bounds.start ? bounds.start : target,
    });
  };
  return (
    <article>
      <div className="activity-line">
        <Switch
          name="Calendar view"
          options={["Week", "Month", "Year", "Lifetime"]}
          selected={mode}
          set={(calendar) => update({ calendar })}
        />
        <label className="act-label">
          Heatmap{" "}
          <Select
            name="Heatmap metric"
            choices={["Plays", "Games", "Minutes"]}
            value={metric}
            set={(activityMetric) => update({ activityMetric })}
          />
        </label>
      </div>
      <div className="activity-line activity-date">
        <div className="act-nav">
          {!lifetime && (
            <button
              className="icon"
              aria-label="Previous interval"
              disabled={
                start <= "0001-01-01" ||
                (!!bounds.start && start <= bounds.start)
              }
              onClick={() => move(-1)}
            >
              <ChevronLeft size={17} />
            </button>
          )}
          <h2 aria-live="polite">{title}</h2>
          {!lifetime && (
            <button
              className="icon"
              aria-label="Next interval"
              disabled={
                end >= "9999-12-31" || (!!bounds.end && end >= bounds.end)
              }
              onClick={() => move(1)}
            >
              <ChevronRight size={17} />
            </button>
          )}
        </div>
        {!lifetime && (
          <div className="act-nav">
            <button
              className="link"
              onClick={() => update({ activityDate: undefined })}
            >
              Latest play
            </button>
            <input
              aria-label="Go to date"
              type="date"
              min={bounds.start || "0001-01-01"}
              max={bounds.end || "9999-12-31"}
              value={anchor}
              onChange={(e) => {
                if (e.target.value && e.target.validity.valid)
                  update({ activityDate: e.target.value });
              }}
            />
          </div>
        )}
      </div>
      <div className="activity-facts">
        <Evidence rows={scoped} title={title} full={lifetime}>
          {scoped.length} plays
        </Evidence>
        {lifetime && <span>Across all periods</span>}
        <span>{byDay.size} active days</span>
        <span>{measure(scoped, "Games")} games</span>
        <span>{duration(measure(scoped, "Minutes"))} played</span>
      </div>
      {lifetime ? (
        <Lifetime rows={scoped} metric={metric} />
      ) : mode === "Year" ? (
        <div className="activity-months">
          {months.map((m, i) => {
            const day = year + "-" + String(i + 1).padStart(2, "0") + "-01";
            return (
              <div key={m}>
                <button
                  className="link"
                  onClick={() =>
                    update({ calendar: "Month", activityDate: day })
                  }
                >
                  {m}
                </button>
                <CalendarGrid
                  dates={calendarDays(day, "Month", week)}
                  byDay={byDay}
                  metric={metric}
                  max={max}
                  mini
                />
              </div>
            );
          })}
        </div>
      ) : (
        <CalendarGrid dates={dates} byDay={byDay} metric={metric} max={max} />
      )}
      <div className="activity-line heat-key">
        <small>
          {prefs.timeZone} · {unknown} without duration ·{" "}
          {scoped.filter((p) => p.originalDate?.length === 10).length} without
          start time
        </small>
        <div className="act-nav">
          <small>0</small>
          {[0, 1, 2, 3, 4].map((n) => (
            <i key={n} data-level={n} />
          ))}
          <small>
            {lifetime
              ? "More"
              : numberText(max, prefs) + " " + metric.toLowerCase()}
          </small>
        </div>
      </div>
      {!scoped.length && <p>No plays here. Try a different date or filter.</p>}
      {mode === "Week" &&
        timeline(scoped, prefs.timeZone).map(({ play }) => (
          <WeekPlay key={play.uuid} play={play} />
        ))}
    </article>
  );
}
function WeekPlay({ play }: { play: Play }) {
  const { prefs, open } = useExplorer();
  return (
    <button className="act-week" onClick={() => open({ kind: "play", play })}>
      <Art game={play.game} />
      <span>
        <strong>{play.game.name}</strong>
        <small>
          {timestamp(play.originalDate ?? play.date, prefs)} ·{" "}
          {play.place?.name ?? "Location unknown"}
        </small>
      </span>
      <span>{duration(play.minutes)}</span>
    </button>
  );
}
