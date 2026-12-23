import dynamic from "next/dynamic";
import type { ReactNode } from "react";
import { useExplorer } from "../explorer/shared";
import {
  chronological,
  contest,
  groupBy,
  summary,
  individual,
  type Appearance,
  type Contest,
} from "@/domain/contests";
import type { Play } from "@/domain/preview";
import { keyFor } from "@/domain/workspace";
import { EmptyState } from "../ui";
import { DataTable } from "../ui/table";
import { TableSelect } from "../ui/select";
import { Face } from "../avatar";
import { Evidence, Meter, useFormat } from "./shared";
import { Rivalries, Missions } from "./comparisons";
import Overview from "./overview";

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
  const outside =
    gameId !== undefined && !games.some((g) => g.id === gameId)
      ? [
          {
            value: String(gameId),
            label:
              library.games?.find((g) => g.id === gameId)?.name ??
              "Outside filters",
          },
        ]
      : [];
  const picker = (
    <TableSelect
      label="Game"
      value={String(gameId ?? "")}
      tabs={[
        {
          name: "Game",
          choices: [
            ...games.map((g) => ({ value: String(g.id), label: g.name })),
            ...outside,
          ],
        },
      ]}
      set={(v) =>
        update({
          analysisGame: Number(v),
          scorePlayers: undefined,
          scoreBoard: undefined,
          scoreVariant: undefined,
          scoreExpansion: undefined,
          ratingPlayer: undefined,
        })
      }
    />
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
    "Player count": (r) => r.play.players.length + " players",
    Experience: (r) => {
      const n = experience.get(r.play)?.get(r.member.player.id) ?? 0;
      return n === 1 ? "First recorded" : n <= 5 ? "2–5 plays" : "6+ plays";
    },
  };
  // A stored choice can name a condition that no longer exists.
  const dimension =
    view.breakdown && view.breakdown in dimensions
      ? view.breakdown
      : "Starting player";
  const data = individual(contests);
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
        <TableSelect
          label="Compare by"
          value={dimension}
          tabs={[
            {
              name: "Condition",
              choices: Object.keys(dimensions).map((d) => ({
                value: d,
                label: d,
              })),
            },
          ]}
          set={(breakdown) => update({ breakdown })}
        />
        <TableSelect
          label="Player"
          value={view.trendPlayer === undefined ? "" : String(view.trendPlayer)}
          tabs={[
            {
              name: "Player",
              choices: [
                { value: "", label: "All players" },
                ...people.map((p) => ({
                  value: String(p.id),
                  label: p.name,
                  icon: <Face player={p} />,
                })),
                ...(view.trendPlayer !== undefined &&
                !people.some((p) => p.id === view.trendPlayer)
                  ? [
                      {
                        value: String(view.trendPlayer),
                        label: "Outside filters",
                      },
                    ]
                  : []),
              ],
            },
          ]}
          set={(v) => update({ trendPlayer: v ? Number(v) : undefined })}
        />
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
  // Overview has its own period and games. The header filters do not apply.
  if (section === "Overview") return <Overview />;
  const scope = chronological(plays, prefs.timeZone).map((r) => r.play);
  const contests = scope.map(contest);
  let body: ReactNode;
  if (!scope.length)
    body = (
      <EmptyState title="No matching plays">
        Change the period or the filters.
      </EmptyState>
    );
  else if (section === "Co-op")
    body = <Missions plays={scope.filter((p) => p.coop)} />;
  else if (section === "Conditions")
    body = <Conditions contests={contests} history={all} />;
  else body = <Rivalries contests={contests} />;
  return <div className="detail-stack analytics">{body}</div>;
}
