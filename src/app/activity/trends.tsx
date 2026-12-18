import type { Play } from "@/domain/preview";
import { groupBy, appearances, contest, cooperative } from "@/domain/contests";
import {
  days,
  months,
  weekday,
  measure,
  activityStreak,
  gamingGroups,
  memories,
  winStreak,
} from "@/domain/activity";
import { timeline, people } from "@/domain/sessions";
import {
  dateText,
  keyFor,
  matchesPlay,
  normalizeSearch,
} from "@/domain/workspace";
import { Evidence } from "../analytics/shared";
import {
  duration,
  Find,
  useExplorer,
  usePage,
  LinkTo,
  HistoryList,
} from "../explorer/shared";
import { useMemo } from "react";

export function Outcomes({ rows }: { rows: Play[] }) {
  const results = groupBy(
    appearances(rows.filter((p) => !p.teams && !p.coop).map(contest)),
    (r) => keyFor(r.member.player),
  );
  const coop = rows.filter((p) => p.coop);
  const summary = cooperative(coop);
  return (
    <div className="act-outcomes">
      {!!results.size && (
        <>
          <small>Individual wins / eligible plays</small>
          <div className="activity-facts">
            {[...results.values()]
              .sort(
                (a, b) =>
                  b.filter((x) => x.won).length - a.filter((x) => x.won).length,
              )
              .map((group) => {
                const player = group[0].member.player;
                return (
                  <span key={player.id}>
                    <LinkTo kind="players" item={player} />{" "}
                    {group.filter((r) => r.won).length}/{group.length}
                  </span>
                );
              })}
          </div>
        </>
      )}
      {!!coop.length && (
        <small>
          Cooperative · {summary.wins} won · {summary.losses} lost ·{" "}
          {summary.unknown} unknown
        </small>
      )}
    </div>
  );
}
function Bars({
  labels,
  groups,
}: {
  labels: string[];
  groups: Map<string, Play[]>;
}) {
  const max = labels.reduce(
    (n, k) => Math.max(n, groups.get(k)?.length ?? 0),
    1,
  );
  return (
    <div className="act-bars">
      {labels.map((k) => {
        const rows = groups.get(k) ?? [];
        return (
          <div key={k}>
            <span>{k}</span>
            <div>
              <i style={{ width: (rows.length / max) * 100 + "%" }} />
            </div>
            <Evidence title={k + " · Plays"} rows={rows} />
          </div>
        );
      })}
    </div>
  );
}
export function Groups() {
  const { plays, prefs, view, update } = useExplorer();
  const selected = view.filters.players;
  const subset =
    !!view.subset && selected.length >= 2 && view.filters.match !== "Exact";
  const groups = gamingGroups(plays, subset ? selected : []).filter((g) =>
    normalizeSearch(g.members.map((m) => m.name).join(" ")).includes(
      normalizeSearch(view.query),
    ),
  );
  const { rows, pager } = usePage(groups, 10);
  return (
    <>
      <article>
        <div className="toolbar">
          <Find placeholder="Find a group by player" />
          <label className="act-label">
            <input
              type="checkbox"
              checked={subset}
              disabled={selected.length < 2}
              onChange={(e) =>
                update({
                  subset: e.target.checked,
                  ...(e.target.checked
                    ? { filters: { ...view.filters, match: "All" } }
                    : {}),
                })
              }
            />
            Include other players
          </label>
        </div>
        <small>
          {groups.length} groups ·{" "}
          {subset
            ? "Every selected player is present. Guests can join."
            : "Exact lineups of at least two identified people. Select two or more players in Filters to follow a group with guests. Including others switches player matching to All."}
        </small>
      </article>
      {!groups.length && (
        <article>
          No matching groups. Check your filters or choose a wider period.
        </article>
      )}
      <div className="act-pair">
        {rows.map((g) => {
          const times = groupBy(g.plays, (p) => p.date.slice(0, 7));
          const attendance = groupBy(
            g.plays.flatMap((p) => people([p])),
            keyFor,
          );
          return (
            <article key={g.members.map(keyFor).join("|")}>
              <h2>{g.members.map((m) => m.name).join(" · ")}</h2>
              <div className="activity-facts">
                <Evidence title="Group plays" rows={g.plays}>
                  {g.plays.length} plays
                </Evidence>
                <span>{measure(g.plays, "Games")} games</span>
                <span>{duration(measure(g.plays, "Minutes"))} played</span>
              </div>
              <small>
                {dateText(g.plays.at(-1)!.date, prefs)} –{" "}
                {dateText(g.plays[0].date, prefs)}
              </small>
              <Outcomes rows={g.plays} />
              <details>
                <summary>Attendance and trends</summary>
                <p>
                  {[...attendance.values()]
                    .map((list) => list[0].name + " (" + list.length + ")")
                    .join(", ")}
                </p>
                <small>Plays per active month</small>
                <Bars labels={[...times.keys()].sort()} groups={times} />
              </details>
            </article>
          );
        })}
      </div>
      {pager}
    </>
  );
}
export function Streaks() {
  const { library, prefs, plays, today, bounds } = useExplorer();
  const reference = library.sample ? "2025-12-31" : today;
  const asOf = bounds.end && bounds.end < reference ? bounds.end : reference;
  const win = useMemo(
    () =>
      library.me
        ? winStreak(
            timeline(
              plays.filter((p) => p.date <= asOf),
              prefs.timeZone,
            ).map((e) => e.play),
            library.me,
          )
        : undefined,
    [plays, asOf, prefs.timeZone, library.me],
  );
  return (
    <>
      <article>
        <h2>Activity streaks</h2>
        <p>
          As of {dateText(asOf, prefs)} · Current runs include the previous
          period while this one is still open. Weeks start on {prefs.weekStart}.
        </p>
        <div className="act-runs">
          {["Day", "Week", "Month"].map((unit) => {
            const { best, current } = activityStreak(
              plays,
              asOf,
              unit,
              prefs.weekStart,
            );
            return (
              <div key={unit}>
                <small>Consecutive {unit.toLowerCase()}s</small>
                <strong>
                  <Evidence title={"Current · " + unit} rows={current.plays}>
                    {current.count}
                  </Evidence>
                </strong>
                Best{" "}
                <Evidence title={"Longest · " + unit} rows={best.plays}>
                  {best.count}
                </Evidence>
              </div>
            );
          })}
          {win && (
            <div>
              <small>Wins · {library.me!.name}</small>
              <strong>
                <Evidence title="Current wins" rows={win.current}>
                  {win.current.length}
                </Evidence>
              </strong>
              Best{" "}
              <Evidence title="Longest winning run" rows={win.best}>
                {win.best.length}
              </Evidence>
            </div>
          )}
        </div>
        {win && (
          <small>
            Shared wins count once. Skipped {win.skipped} team, cooperative,
            solo or unresolved plays. Simultaneous starts use play ID order.
          </small>
        )}
      </article>
      <div className="act-pair">
        <article>
          <h2>Plays by weekday</h2>
          <Bars
            labels={
              prefs.weekStart === "Sunday" ? days : [...days.slice(1), days[0]]
            }
            groups={groupBy(plays, (p) => days[weekday(p.date)])}
          />
        </article>
        <article>
          <h2>Plays by month</h2>
          <Bars
            labels={months}
            groups={groupBy(
              plays,
              (p) => months[Number(p.date.slice(5, 7)) - 1],
            )}
          />
        </article>
      </div>
    </>
  );
}
export function Memories() {
  const { all, today, view, update, prefs, open } = useExplorer();
  const date = view.memoryDate ?? today;
  const source = all.filter((p) =>
    matchesPlay(p, view.filters, { start: "", end: "" }),
  );
  const result = memories(source, date);
  const last = source.find((p) => !p.ignored && p.date < today);
  return (
    <>
      <article>
        <div className="activity-line">
          <h2>On this day</h2>
          <div className="act-nav">
            <button
              className="link"
              onClick={() => update({ memoryDate: today })}
            >
              Today
            </button>
            <input
              aria-label="Memory date"
              type="date"
              min="0001-01-01"
              max="9999-12-31"
              value={date}
              onChange={(e) => {
                if (e.target.value && e.target.validity.valid)
                  update({ memoryDate: e.target.value });
              }}
            />
          </div>
        </div>
        <p>
          Earlier years on the same month and day across all periods. Other
          filters still apply.
        </p>
        {result.anniversaries.length > 0 && (
          <>
            <h2>First play anniversaries</h2>
            {result.anniversaries.map((p) => (
              <button
                key={p.uuid}
                className="act-week"
                onClick={() => open({ kind: "play", play: p })}
              >
                <strong>{p.game.name}</strong>
                <span>
                  {Number(date.slice(0, 4)) - Number(p.date.slice(0, 4))} yr ·{" "}
                  {dateText(p.date, prefs)}
                </span>
              </button>
            ))}
          </>
        )}
        {!result.plays.length && (
          <>
            <p>No earlier plays on this date.</p>
            {last && (
              <button
                className="link"
                onClick={() => open({ kind: "play", play: last })}
              >
                Revisit {dateText(last.date, prefs)}
              </button>
            )}
          </>
        )}
      </article>
      {!!result.plays.length && (
        <article>
          <h2>
            {result.plays.length} past{" "}
            {result.plays.length === 1 ? "play" : "plays"}
          </h2>
          <HistoryList items={result.plays} mode="Timeline" />
        </article>
      )}
    </>
  );
}
