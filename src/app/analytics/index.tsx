import dynamic from "next/dynamic";
import { useExplorer, Switch } from "../explorer/shared";
import {
  appearances,
  chronological,
  contest,
  groupBy,
  summary,
  type Appearance,
  type Contest,
} from "@/domain/contests";
import type { Play } from "@/domain/preview";
import { Evidence, Exclusions, Meter, Table, useFormat } from "./shared";
import { Rivalries, Missions } from "./comparisons";
import Scores from "./scores";
import "./style.css";

const Rankings = dynamic(() => import("./rankings"), {
  loading: () => <article role="status">Calculating ratings…</article>,
});
const sections = [
  "Overview",
  "Rankings",
  "Head-to-head",
  "Scores & records",
  "Co-op",
  "Trends",
];

function Results({
  rows,
  teams,
  contests,
}: {
  rows: Appearance[];
  teams: boolean;
  contests: Contest[];
}) {
  const { num } = useFormat(),
    { open } = useExplorer();
  const people = [...groupBy(rows, (r) => r.member.player.id).values()].sort(
    (a, b) => b.length - a.length || summary(b).wins - summary(a).wins,
  );
  if (!people.length) return null;
  const attempts = groupBy(
    contests
      .filter(
        (c) =>
          !!c.play.teams === teams && !c.play.coop && c.play.players.length > 1,
      )
      .flatMap((c) => c.play.players),
    (p) => p.id,
  );
  const title = teams ? "Team results by player" : "Individual results";
  return (
    <article>
      <h2>{title}</h2>
      <p>
        {teams
          ? "Each teammate receives their side’s result. Expectations use the number of opposing sides plus one."
          : "Shared victories count as wins. Adjusted wins split credit equally between winners, then subtract the expected share for each contest."}
      </p>
      <Table
        name={title}
        labels={[
          "Player",
          "Win rate",
          "Wins",
          "Shared",
          "Resolved / played",
          "Adjusted wins",
        ]}
      >
        {people.map((group) => {
          const player = group[0].member.player,
            s = summary(group);
          return (
            <tr key={player.id}>
              <th>
                <button onClick={() => open({ kind: "players", item: player })}>
                  {player.name}
                </button>
              </th>
              <td>
                <Meter rate={s.rate} />
              </td>
              <td>{s.wins}</td>
              <td>{s.shared}</td>
              <td>
                <Evidence
                  title={player.name + " · " + title}
                  rows={group.map((r) => r.play)}
                />{" "}
                / {attempts.get(player.id)?.length ?? group.length}
              </td>
              <td>
                {s.adjusted > 0 ? "+" : ""}
                {num(s.adjusted)}
              </td>
            </tr>
          );
        })}
      </Table>
    </article>
  );
}

function Overview({ contests }: { contests: Contest[] }) {
  const resolved = contests.filter((c) => c.sides.length);
  const ranked = resolved.filter((c) => !c.reason);
  const rows = appearances(resolved);
  const unresolved = contests.filter((c) => !c.sides.length).map((c) => c.play);
  const excluded = groupBy(
    contests.filter((c) => !c.sides.length),
    (c) => c.reason!,
  );
  const cards: [string, Play[], string][] = [
    ["Active plays", contests.map((c) => c.play), "In this selection"],
    [
      "Resolved contests",
      resolved.map((c) => c.play),
      resolved.filter((c) => c.play.teams).length + " with teams",
    ],
    ["Ranked outcomes", ranked.map((c) => c.play), "Eligible for comparisons"],
    [
      "Shared wins",
      resolved
        .filter((c) => c.sides.filter((s) => s.won).length > 1)
        .map((c) => c.play),
      "Contests with a tie for first",
    ],
  ];
  return (
    <>
      <div className="a-cards">
        {cards.map(([label, plays, note]) => (
          <article key={label}>
            <small>{label}</small>
            <b>
              <Evidence title={label} rows={plays} />
            </b>
            <small>{note}</small>
          </article>
        ))}
      </div>
      {unresolved.length > 0 && (
        <article>
          <h2>Outside competitive results</h2>
          <Exclusions
            groups={
              new Map(
                [...excluded].map(([key, v]) => [key, v.map((c) => c.play)]),
              )
            }
          />
        </article>
      )}
      <Results
        contests={contests}
        rows={rows.filter((r) => !r.play.teams)}
        teams={false}
      />
      <Results
        contests={contests}
        rows={rows.filter((r) => r.play.teams)}
        teams
      />
      {resolved.some((c) => c.reason) && (
        <article>
          <Evidence
            title="Winners only"
            rows={resolved.filter((c) => c.reason).map((c) => c.play)}
          >
            Show contests with winners but no full ranking
          </Evidence>
        </article>
      )}
    </>
  );
}

function Trends({
  contests,
  history,
}: {
  contests: Contest[];
  history: Play[];
}) {
  const { view, update, prefs } = useExplorer(),
    { num } = useFormat();
  const experience = new Map<Play, Map<number, number>>(),
    counts = new Map<string, number>();
  for (const { play } of chronological(history, prefs.timeZone)) {
    const record = new Map<number, number>();
    for (const player of play.players) {
      const key = play.game.id + "/" + player.id;
      record.set(player.id, (counts.get(key) ?? 0) + 1);
      counts.set(key, record.get(player.id)!);
    }
    experience.set(play, record);
  }
  const dimensions: Record<string, (r: Appearance) => string> = {
    "Starting player": ({ play, member }) =>
      play.results?.filter((r) => r.starting).length === 1
        ? member.starting
          ? "Started"
          : "Did not start"
        : "Unknown",
    Seat: (r) => (r.member.seat ? "Seat " + r.member.seat : "Unknown"),
    "Role or faction": (r) => r.member.role ?? r.member.teamRole ?? "Unknown",
    Board: (r) => r.play.board ?? "Unknown",
    Expansions: (r) =>
      r.play.expansions
        ?.map((g) => g.name)
        .sort()
        .join(" + ") || "None recorded",
    "Player count": (r) => r.play.players.length + " players",
    Experience: (r) => {
      const n = experience.get(r.play)?.get(r.member.player.id) ?? 0;
      return n === 1 ? "First recorded" : n <= 5 ? "2–5 plays" : "6+ plays";
    },
    Month: (r) => r.play.date.slice(0, 7),
  };
  const dimension = view.breakdown ?? "Starting player";
  const data = appearances(contests);
  const people = [
    ...new Map(data.map((r) => [r.member.player.id, r.member.player])).values(),
  ];
  const filtered = data.filter(
    (r) =>
      view.trendPlayer === undefined || r.member.player.id === view.trendPlayer,
  );
  const groups = groupBy(filtered, dimensions[dimension]);
  return (
    <article>
      <h2>Results by playing conditions</h2>
      <div className="toolbar">
        <select
          aria-label="Compare by"
          value={dimension}
          onChange={(e) => update({ breakdown: e.target.value })}
        >
          {Object.keys(dimensions).map((d) => (
            <option key={d}>{d}</option>
          ))}
        </select>
        <select
          aria-label="Trend player"
          value={view.trendPlayer ?? ""}
          onChange={(e) =>
            update({
              trendPlayer: e.target.value ? Number(e.target.value) : undefined,
            })
          }
        >
          <option value="">All players</option>
          {people.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
          {view.trendPlayer !== undefined &&
            !people.some((p) => p.id === view.trendPlayer) && (
              <option value={view.trendPlayer}>Outside filters</option>
            )}
        </select>
      </div>
      <p>
        Each appearance counts once. Adjusted wins account for shared victories
        and the number of competing sides. Experience includes earlier plays of
        the same game.
      </p>
      {groups.size ? (
        <Table
          name="Conditions"
          labels={[
            dimension,
            "Win rate",
            "Wins",
            "Adjusted wins",
            "Appearances",
            "Plays",
          ]}
        >
          {[...groups].map(([label, rows]) => {
            const s = summary(rows);
            return (
              <tr key={label}>
                <th>{label}</th>
                <td>
                  <Meter rate={s.rate} />
                </td>
                <td>{s.wins}</td>
                <td>{num(s.adjusted)}</td>
                <td>{rows.length}</td>
                <td>
                  <Evidence title={label} rows={rows.map((r) => r.play)} />
                </td>
              </tr>
            );
          })}
        </Table>
      ) : (
        <p>No resolved contests for this selection.</p>
      )}
    </article>
  );
}

export default function Analytics() {
  const { view, update, plays, all, prefs, library, bounds } = useExplorer();
  const { section } = view;
  const choices =
    section === "Rankings"
      ? all.filter((p) => !p.ignored && (!bounds.end || p.date <= bounds.end))
      : plays;
  const games = [...groupBy(choices, (p) => p.game.id).values()]
    .sort((a, b) => b.length - a.length)
    .map((g) => g[0].game);
  const single = section === "Scores & records" || section === "Rankings";
  const matchingIds = new Set(plays.map((p) => p.game.id));
  const preferred = games.find((g) => matchingIds.has(g.id)) ?? games[0];
  const gameId = view.analysisGame ?? (single ? preferred?.id : undefined);
  const scope = chronological(
    plays.filter((p) => gameId === undefined || gameId === p.game.id),
    prefs.timeZone,
  ).map((r) => r.play);
  const contests = scope.map(contest);
  const overall = section === "Rankings" && view.overall;
  return (
    <div className="detail-stack analytics">
      <div className="a-controls">
        <Switch
          name="Analysis"
          selected={section}
          options={sections}
          set={(section) => update({ section })}
        />
        {!overall && (
          <select
            aria-label="Primary game"
            value={gameId ?? ""}
            onChange={(e) =>
              update({
                analysisGame: e.target.value
                  ? Number(e.target.value)
                  : undefined,
                scoreGroup: undefined,
                ratingPlayer: undefined,
              })
            }
          >
            {!single && <option value="">All primary games</option>}
            {games.map((g) => (
              <option key={g.id} value={g.id}>
                {g.name}
              </option>
            ))}
            {gameId !== undefined && !games.some((g) => g.id === gameId) && (
              <option value={gameId}>
                {library.games?.find((g) => g.id === gameId)?.name ??
                  "Outside filters"}
              </option>
            )}
          </select>
        )}
      </div>
      {section === "Rankings" ? (
        <Rankings gameId={gameId} />
      ) : !scope.length ? (
        <article>
          No matching plays. Change the game, date range or filters.
        </article>
      ) : section === "Overview" ? (
        <Overview contests={contests} />
      ) : section === "Head-to-head" ? (
        <Rivalries contests={contests} />
      ) : section === "Co-op" ? (
        <Missions plays={scope.filter((p) => p.coop)} />
      ) : section === "Scores & records" ? (
        <Scores key={gameId} plays={scope} />
      ) : (
        <Trends contests={contests} history={all} />
      )}
    </div>
  );
}
