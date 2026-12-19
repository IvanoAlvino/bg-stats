import type { Play } from "@/domain/preview";
import { groupBy, appearances, contest, cooperative } from "@/domain/contests";
import { measure, gamingGroups } from "@/domain/activity";
import { people } from "@/domain/sessions";
import { dateText, keyFor, normalizeSearch } from "@/domain/workspace";
import { Evidence } from "../analytics/shared";
import {
  duration,
  Find,
  useExplorer,
  usePage,
  LinkTo,
} from "../explorer/shared";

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
