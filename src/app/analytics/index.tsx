import dynamic from "next/dynamic";
import type { ReactNode } from "react";
import { useExplorer } from "../explorer/shared";
import {
  chronological,
  contest,
  groupBy,
  individual,
  summary,
  tally,
  winRates,
  appearances,
  type Appearance,
  type Contest,
  type Tally,
} from "@/domain/contests";
import type { Game, Play, Player } from "@/domain/preview";
import { keyFor } from "@/domain/workspace";
import { EmptyState, StatRow } from "../ui";
import { DataTable } from "../ui/table";
import { Evidence, Exclusions, Meter, useFormat } from "./shared";
import { Rivalries, Missions } from "./comparisons";
import Scores from "./scores";

const Rankings = dynamic(() => import("./rankings"), {
  loading: () => <article role="status">Calculating ratings…</article>,
});

// One rule for every view that needs a single game: an explicit choice wins,
// then a global filter with exactly one game, then the most played game.
export function useGame(choices: Play[]) {
  const { view, update, library, plays } = useExplorer();
  const games = [...groupBy(choices, (p) => p.game.id).values()]
    .sort((a, b) => b.length - a.length)
    .map((g) => g[0].game);
  const pinned =
    view.filters.games.length === 1
      ? games.find((g) => keyFor(g) === view.filters.games[0])
      : undefined;
  const matching = new Set(plays.map((p) => p.game.id));
  const fallback = pinned ?? games.find((g) => matching.has(g.id)) ?? games[0];
  const gameId = view.analysisGame ?? fallback?.id;
  const picker = (
    <label className="field-inline">
      Game
      <select
        aria-label="Game"
        value={gameId ?? ""}
        onChange={(e) =>
          update({
            analysisGame: Number(e.target.value),
            scorePlayers: undefined,
            scoreBoard: undefined,
            scoreVariant: undefined,
            scoreExpansion: undefined,
            ratingPlayer: undefined,
          })
        }
      >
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
    </label>
  );
  return { gameId, picker };
}

export function RankingsPage() {
  const { all, bounds, view } = useExplorer();
  const { gameId, picker } = useGame(
    all.filter((p) => !p.ignored && (!bounds.end || p.date <= bounds.end)),
  );
  return (
    <div className="detail-stack analytics">
      {!view.overall && <div className="a-controls">{picker}</div>}
      <Rankings gameId={gameId} />
    </div>
  );
}

export function Results({
  rows,
  teams,
}: {
  rows: Appearance[];
  teams: boolean;
}) {
  const { num } = useFormat(),
    { open } = useExplorer();
  const people = [...groupBy(rows, (r) => r.member.player.id).values()].sort(
    (a, b) => b.length - a.length || summary(b).wins - summary(a).wins,
  );
  if (!people.length) return null;
  const title = teams ? "Team results by player" : "Individual results";
  return (
    <article>
      <h2>{title}</h2>
      <p>
        {teams
          ? "Each teammate receives their side’s result. Expectations use the number of opposing sides plus one."
          : "Shared victories count as wins. Adjusted wins split credit equally between winners, then subtract the expected share for each contest."}
      </p>
      <DataTable
        name={title}
        rows={people.map((group) => ({
          player: group[0].member.player,
          group,
          s: summary(group),
        }))}
        rowKey={(r) => r.player.id}
        columns={[
          {
            label: "Player",
            sort: (r) => r.player.name,
            cell: ({ player }) => (
              <button onClick={() => open({ kind: "players", item: player })}>
                {player.name}
              </button>
            ),
          },
          {
            label: "Win rate",
            sort: (r) => r.s.rate,
            cell: (r) => <Meter rate={r.s.rate} />,
          },
          {
            label: "Wins",
            sort: (r) => r.s.wins,
            cell: ({ player, group, s }) => (
              <Evidence
                title={player.name + " · " + title}
                rows={group.map((r) => r.play)}
              >
                {s.wins}
              </Evidence>
            ),
          },
          {
            label: "Shared wins",
            sort: (r) => r.s.shared,
            cell: (r) => r.s.shared,
          },
          {
            label: "Adjusted wins",
            sort: (r) => r.s.adjusted,
            cell: ({ s }) => (s.adjusted > 0 ? "+" : "") + num(s.adjusted),
          },
        ]}
      />
    </article>
  );
}

function Cell({ t, label }: { t?: Tally; label: string }) {
  const { inspect, view } = useExplorer(),
    { num } = useFormat();
  // Whole percentages: the matrix is for comparison at a glance.
  const percent = (n?: number) =>
    n === undefined ? "—" : num(Math.round(n * 100)) + "%";
  if (!t) return <td>—</td>;
  return (
    <td>
      <button
        className={t.resolved < 3 ? "thin" : ""}
        style={{
          background:
            "color-mix(in srgb, var(--accent) " +
            (6 + (t.rate ?? 0) * 40) +
            "%, var(--surface))",
        }}
        aria-label={
          label +
          ": " +
          percent(t.rate) +
          ", " +
          t.wins +
          " wins in " +
          t.resolved +
          " appearances"
        }
        title={t.resolved < 3 ? "Fewer than 3 plays with a winner" : undefined}
        onClick={() => inspect(label, t.plays, view.filters)}
      >
        <b>{percent(t.rate)}</b>
        <small>
          {t.wins} of {t.resolved} won
        </small>
      </button>
    </td>
  );
}

// Players × games. The same numbers appear on the game page (Players tab) and
// on the player page (Games tab); the headers link to those pages.
function WinRates({ contests }: { contests: Contest[] }) {
  const { view, update, open, library } = useExplorer();
  const rows = individual(contests);
  const resolved = contests.filter((c) => c.sides.length);
  const excluded = groupBy(
    contests.filter((c) => !c.sides.length),
    (c) => c.reason!,
  );
  const people = [...groupBy(rows, (r) => r.member.player.id).values()]
    .sort(
      (a, b) =>
        Number(b[0].member.player.id === library.me?.id) -
          Number(a[0].member.player.id === library.me?.id) ||
        b.length - a.length,
    )
    .map((g) => g[0].member.player);
  const titles = [...groupBy(rows, (r) => r.play.game.id).values()]
    .sort(
      (a, b) =>
        new Set(b.map((r) => r.play)).size - new Set(a.map((r) => r.play)).size,
    )
    .map((g) => g[0].play.game);
  const limit = view.limit ?? 12;
  const flip = !!view.transpose;
  const cut = <T,>(list: T[]) => (limit ? list.slice(0, limit) : list);
  const rowItems: (Player | Game)[] = cut(flip ? titles : people);
  const colItems: (Player | Game)[] = cut(flip ? people : titles);
  const byPlayer = (r: Appearance) => r.member.player.id;
  const byGame = (r: Appearance) => r.play.game.id;
  const table = winRates(
    rows,
    flip ? byGame : byPlayer,
    flip ? byPlayer : byGame,
  );
  const columnTotals = winRates(rows, flip ? byPlayer : byGame);
  const header = (item: Player | Game, asRow: boolean) => {
    const game = flip === asRow;
    return (
      <button
        className="link"
        title={
          game ? "Open the game’s Players tab" : "Open the player’s Games tab"
        }
        onClick={() =>
          open(
            { kind: game ? "games" : "players", item },
            undefined,
            game ? "Players" : "Games",
          )
        }
      >
        {item.name}
        {!game && library.me?.id === item.id ? " · You" : ""}
      </button>
    );
  };
  const name = (r: Player | Game, c: Player | Game) =>
    flip ? c.name + " · " + r.name : r.name + " · " + c.name;
  return (
    <>
      <StatRow
        stats={[
          {
            label: "Active plays",
            value: (
              <Evidence
                title="Active plays"
                rows={contests.map((c) => c.play)}
              />
            ),
            note: "In this selection",
          },
          {
            label: "Resolved contests",
            value: (
              <Evidence
                title="Resolved contests"
                rows={resolved.map((c) => c.play)}
              />
            ),
            note: resolved.filter((c) => c.play.teams).length + " with teams",
          },
          {
            label: "Ranked outcomes",
            value: (
              <Evidence
                title="Ranked outcomes"
                rows={resolved.filter((c) => !c.reason).map((c) => c.play)}
              />
            ),
            note: "Used by Head-to-head",
          },
          {
            label: "Shared wins",
            value: (
              <Evidence
                title="Shared wins"
                rows={resolved
                  .filter((c) => c.sides.filter((s) => s.won).length > 1)
                  .map((c) => c.play)}
              />
            ),
            note: "Contests with a tie for first",
          },
        ]}
      />
      <article>
        <h2>Win rates by player and game</h2>
        <p>
          Individual competitive appearances. A shared win counts as a win.
          Team, co-op, solo and unclear results are not included. Pale cells
          have fewer than 3 appearances. Select a cell to see its plays, or a
          name to open its page.
        </p>
        <div className="matrix-toolbar">
          <div className="tabs" role="group" aria-label="Rows">
            {["Players as rows", "Games as rows"].map((label, i) => (
              <button
                key={label}
                aria-pressed={flip === !!i}
                onClick={() => update({ transpose: !!i })}
              >
                {label}
              </button>
            ))}
          </div>
          <label className="field-inline">
            Show
            <select
              aria-label="Show rows and columns"
              value={limit}
              onChange={(e) => update({ limit: Number(e.target.value) })}
            >
              <option value={12}>Top 12</option>
              <option value={24}>Top 24</option>
              <option value={0}>All</option>
            </select>
          </label>
          <small>
            {people.length} players · {titles.length} games
          </small>
        </div>
        {rowItems.length ? (
          <div
            role="region"
            aria-label="Win-rate matrix"
            tabIndex={0}
            className="table-box win-matrix"
          >
            <table>
              <thead>
                <tr>
                  <th scope="col">{flip ? "Game" : "Player"}</th>
                  <th scope="col" className="total">
                    {flip ? "All players" : "All games"}
                  </th>
                  {colItems.map((c) => (
                    <th key={c.id} scope="col">
                      {header(c, false)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rowItems.map((r) => {
                  const line = table.get(r.id);
                  return (
                    <tr key={r.id}>
                      <th scope="row">{header(r, true)}</th>
                      <Cell
                        t={line?.total}
                        label={
                          r.name + (flip ? " · All players" : " · All games")
                        }
                      />
                      {colItems.map((c) => (
                        <Cell
                          key={c.id}
                          t={line?.cells.get(c.id)}
                          label={name(r, c)}
                        />
                      ))}
                    </tr>
                  );
                })}
                <tr className="total-row">
                  <th scope="row">{flip ? "All games" : "All players"}</th>
                  <Cell t={tally(rows)} label="All appearances" />
                  {colItems.map((c) => (
                    <Cell
                      key={c.id}
                      t={columnTotals.get(c.id)?.total}
                      label={
                        c.name + (flip ? " · All games" : " · All players")
                      }
                    />
                  ))}
                </tr>
              </tbody>
            </table>
          </div>
        ) : (
          <p>No individual competitive results in this selection.</p>
        )}
      </article>
      {excluded.size > 0 && (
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
      <Results rows={appearances(resolved).filter((r) => r.play.teams)} teams />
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

function Conditions({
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
        <DataTable
          name="Conditions"
          rows={[...groups].map(([label, rows]) => ({
            label,
            rows,
            s: summary(rows),
          }))}
          rowKey={(r) => r.label}
          columns={[
            { label: dimension, sort: (r) => r.label, cell: (r) => r.label },
            {
              label: "Win rate",
              sort: (r) => r.s.rate,
              cell: (r) => <Meter rate={r.s.rate} />,
            },
            { label: "Wins", sort: (r) => r.s.wins, cell: (r) => r.s.wins },
            {
              label: "Adjusted wins",
              sort: (r) => r.s.adjusted,
              cell: (r) => num(r.s.adjusted),
            },
            {
              label: "Appearances",
              sort: (r) => r.rows.length,
              cell: (r) => r.rows.length,
            },
            {
              label: "Plays",
              sort: (r) => new Set(r.rows.map((x) => x.play)).size,
              cell: (r) => (
                <Evidence title={r.label} rows={r.rows.map((x) => x.play)} />
              ),
            },
          ]}
        />
      ) : (
        <p>No resolved contests for this selection.</p>
      )}
    </article>
  );
}

export default function Insights() {
  const { view, plays, prefs, all } = useExplorer();
  const { section } = view;
  const single = section === "Scores & records";
  const { gameId, picker } = useGame(plays);
  const scope = chronological(
    plays.filter((p) => !single || p.game.id === gameId),
    prefs.timeZone,
  ).map((r) => r.play);
  const contests = scope.map(contest);
  let body: ReactNode;
  if (!scope.length)
    body = (
      <EmptyState title="No matching plays">
        Change the game, the period or the filters.
      </EmptyState>
    );
  else if (section === "Head-to-head") body = <Rivalries contests={contests} />;
  else if (section === "Co-op")
    body = <Missions plays={scope.filter((p) => p.coop)} />;
  else if (section === "Scores & records")
    body = <Scores key={gameId} plays={scope} />;
  else if (section === "Conditions")
    body = <Conditions contests={contests} history={all} />;
  else body = <WinRates contests={contests} />;
  return (
    <div className="detail-stack analytics">
      {single && <div className="a-controls">{picker}</div>}
      {body}
    </div>
  );
}
