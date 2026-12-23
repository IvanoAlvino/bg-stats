import { MapPin } from "lucide-react";
import {
  type Dimension,
  dateText,
  emptyFilters,
  keyFor,
  numberText,
} from "@/domain/workspace";
import { yearRows, type YearRow } from "@/domain/profile";
import {
  byFrequency,
  totals,
  type Game,
  type Play,
  type Player,
} from "@/domain/preview";
import {
  appearances,
  comparison,
  contest,
  groupBy,
  individual,
  tally,
  winRates,
  type Tally,
} from "@/domain/contests";
import { winsText } from "@/domain/analytics";
import { Evidence, Meter, useFormat } from "../analytics/shared";
import { DataTable, type Column } from "../ui/table";
import { EmptyState, SectionTabs, StatRow } from "../ui";
import { profileSections } from "../use-navigation";
import { AvatarEditor, PlayerName } from "../avatar";
import { LinkTo, HistoryList, duration, useExplorer } from "./shared";

export function Ranking({
  title,
  kind,
  items,
}: {
  title: string;
  kind: Dimension;
  items: ReturnType<typeof byFrequency<Player>>;
}) {
  return (
    <article>
      <h2>{title}</h2>
      {!items.length ? (
        <p>No matching records.</p>
      ) : (
        <div className="ranking">
          {items.map(({ item, count }) => (
            <div key={item.id}>
              <LinkTo kind={kind} item={item} />
              <span>
                {count} {count === 1 ? "play" : "plays"}
              </span>
            </div>
          ))}
        </div>
      )}
    </article>
  );
}

function PlayerGames({ player, history }: { player: Player; history: Play[] }) {
  const { open, prefs } = useExplorer(),
    { num } = useFormat();
  const mine = individual(history.map(contest)).filter(
    (r) => r.member.player.id === player.id,
  );
  const rates = winRates(mine, (r) => r.play.game.id);
  const games = [...groupBy(history, (p) => p.game.id).values()].sort(
    (a, b) => b.length - a.length,
  );
  const total = tally(mine);
  type Row = { game?: Game; plays: Play[]; t?: Tally };
  const columns: Column<Row>[] = [
    {
      label: "Game",
      sort: (r) => r.game?.name,
      cell: ({ game }) =>
        game ? (
          <button
            className="link"
            onClick={() => open({ kind: "games", item: game })}
          >
            {game.name}
          </button>
        ) : (
          "All games"
        ),
    },
    {
      label: "Plays",
      sort: (r) => r.plays.length,
      cell: (r) => <Evidence title={player.name + " · plays"} rows={r.plays} />,
    },
    { label: "Wins", sort: (r) => r.t?.wins ?? 0, cell: (r) => r.t?.wins ?? 0 },
    {
      label: "Win rate",
      sort: (r) => r.t?.rate,
      cell: (r) => <Meter rate={r.t?.rate} />,
    },
    {
      label: "Adjusted wins",
      sort: (r) => r.t?.adjusted,
      cell: ({ t }) =>
        t ? (t.adjusted > 0 ? "+" : "") + num(t.adjusted) : "—",
    },
    {
      label: "Last played",
      sort: (r) => r.plays[0]?.date,
      cell: (r) => (r.plays[0] ? dateText(r.plays[0].date, prefs) : "—"),
    },
  ];
  return (
    <article className="analytics">
      <h2>Win rate by game</h2>
      <p>
        Individual competitive plays. A shared win counts as a win. Team, co-op
        and solo plays count in Plays only. Select a game to compare all its
        players.
      </p>
      <DataTable
        name="Win rate by game"
        columns={columns}
        pinned={[{ plays: history, t: total.resolved ? total : undefined }]}
        rows={games.map((plays) => ({
          game: plays[0].game,
          plays,
          t: rates.get(plays[0].game.id)?.total,
        }))}
        rowKey={(r) => r.game?.id ?? "all"}
        rowClass={(r) => (r.game ? undefined : "total-row")}
      />
    </article>
  );
}

function PlayerOpponents({
  player,
  history,
}: {
  player: Player;
  history: Play[];
}) {
  const { analyze } = useExplorer();
  const ranked = history
    .map(contest)
    .filter((c) => !c.reason && c.sides.length);
  const others = [
    ...groupBy(
      appearances(ranked).filter((r) => r.member.player.id !== player.id),
      (r) => r.member.player.id,
    ).values(),
  ].map((g) => g[0].member.player);
  const rows = others
    .map((o) => ({ o, m: comparison(ranked, player, o) }))
    .filter(({ m }) => m.meetings.length)
    .sort((a, b) => b.m.meetings.length - a.m.meetings.length);
  if (!rows.length)
    return (
      <EmptyState title="No ranked opponents">
        Head-to-head needs ranked plays where this player and another player are
        on opposing sides.
      </EmptyState>
    );
  return (
    <article className="analytics">
      <h2>Opponents</h2>
      <p>
        How often {player.name} finished ahead of each opponent in ranked
        meetings. Ties count half. Select an opponent for the full comparison.
      </p>
      <DataTable
        name="Opponents"
        rows={rows}
        rowKey={(r) => r.o.id}
        columns={[
          {
            label: "Opponent",
            sort: (r) => r.o.name,
            cell: ({ o }) => (
              <button
                className="link"
                onClick={() =>
                  analyze({
                    section: "Head-to-head",
                    focusPlayer: player.id,
                    opponent: o.id,
                  })
                }
              >
                <PlayerName player={o} />
              </button>
            ),
          },
          {
            label: "Meetings",
            sort: (r) => r.m.meetings.length,
            cell: ({ o, m }) => (
              <Evidence
                title={player.name + " vs " + o.name}
                rows={m.meetings}
              />
            ),
          },
          { label: "Ahead", sort: (r) => r.m.ahead, cell: (r) => r.m.ahead },
          { label: "Tied", sort: (r) => r.m.ties, cell: (r) => r.m.ties },
          { label: "Behind", sort: (r) => r.m.behind, cell: (r) => r.m.behind },
          {
            label: "Finished ahead",
            sort: (r) => r.m.rate,
            cell: (r) => <Meter rate={r.m.rate} />,
          },
        ]}
      />
    </article>
  );
}

// The plays of each year. The number of plays opens the plays of that year.
function Years({
  item,
  kind,
  history,
}: {
  item: Player;
  kind: Exclude<Dimension, "games">;
  history: Play[];
}) {
  const { prefs, inspect } = useExplorer(),
    { percent } = useFormat();
  const player = kind === "players";
  const rows = yearRows(history, player ? item : undefined);
  // One year says nothing more than the figures above.
  if (rows.length < 2) return null;
  const columns: Column<YearRow>[] = [
    { label: "Year", sort: (r) => r.year, cell: (r) => r.year },
    {
      label: "Plays",
      sort: (r) => r.plays.length,
      cell: (r) => (
        <button
          className="link"
          title={"Show the plays of " + r.year}
          onClick={() =>
            inspect(item.name + " · " + r.year, r.plays, {
              ...emptyFilters(r.year),
              [kind]: [keyFor(item)],
            })
          }
        >
          {numberText(r.plays.length, prefs)}
        </button>
      ),
    },
    { label: "Games", sort: (r) => r.games, cell: (r) => r.games },
    {
      label: "Playtime",
      sort: (r) => r.minutes,
      cell: (r) => (r.minutes ? duration(r.minutes) : "—"),
    },
    ...(player
      ? ([
          {
            label: "Win rate",
            sort: (r) => r.result?.rate,
            cell: (r) =>
              r.result?.rate === undefined ? (
                "—"
              ) : (
                <span title={winsText(r.result.wins, r.result.resolved)}>
                  {percent(r.result.rate)}
                </span>
              ),
          },
        ] satisfies Column<YearRow>[])
      : []),
  ];
  return (
    <article>
      <h2>By year</h2>
      <DataTable
        name={"By year · " + kind}
        columns={columns}
        rows={rows}
        rowKey={(r) => r.year}
      />
    </article>
  );
}

// Players and locations. A game has its own page in game.tsx.
export function Profile({
  item,
  kind,
}: {
  item: Player;
  kind: Exclude<Dimension, "games">;
}) {
  const { plays, prefs, view, update, revision } = useExplorer(),
    { percent } = useFormat();
  const player = kind === "players";
  const history = plays.filter((p) =>
    player ? p.players.some((v) => v.id === item.id) : p.place?.id === item.id,
  );
  const stats = totals(history);
  const mine = player
    ? tally(
        individual(history.map(contest)).filter(
          (r) => r.member.player.id === item.id,
        ),
      )
    : undefined;
  const { section } = view;
  const last = history[0],
    first = history.at(-1);
  const players = byFrequency(history, (p) =>
    p.players.filter((v) => !player || v.id !== item.id),
  );
  return (
    <div className="detail-stack">
      <article className="identity">
        {player ? (
          // Only a player of the saved library can have a picture.
          // The key resets the error text when the profile shows another player.
          <AvatarEditor
            key={item.id}
            player={item}
            editable={revision !== undefined}
          />
        ) : (
          <i className="avatar">
            <MapPin />
          </i>
        )}
        <div className="flex-1">
          <h2>{player ? "Player" : "Location"}</h2>
          {first && last && (
            <p>
              {dateText(first.date, prefs)} – {dateText(last.date, prefs)}
            </p>
          )}
        </div>
      </article>
      <StatRow
        stats={[
          { label: "Matching plays", value: numberText(stats.plays, prefs) },
          { label: "Playtime", value: duration(stats.minutes) },
          { label: "Games", value: stats.games },
          player && mine
            ? {
                label: "Win rate",
                value: percent(mine.rate),
                note: winsText(mine.wins, mine.resolved),
              }
            : { label: "Players", value: stats.players },
        ]}
      />
      <SectionTabs
        name="Details"
        options={profileSections[kind]}
        selected={section}
        set={(section) => update({ section, index: 0 })}
      />
      {section === "Overview" && (
        <>
          <article>
            <div className="heading">
              <h2>Recent plays</h2>
              {history.length > 5 && (
                <button
                  className="link"
                  onClick={() => update({ section: "Plays" })}
                >
                  View all
                </button>
              )}
            </div>
            <HistoryList items={history.slice(0, 5)} />
          </article>
          <Years item={item} kind={kind} history={history} />
          <div className="profile-pair">
            <Ranking
              title="Games played"
              items={byFrequency(history, (p) => [p.game])}
              kind="games"
            />
            <Ranking
              title={player ? "Played with" : "Players"}
              items={players}
              kind="players"
            />
            {player && (
              <Ranking
                title="Locations"
                items={byFrequency(history, (p) => (p.place ? [p.place] : []))}
                kind="locations"
              />
            )}
          </div>
        </>
      )}
      {section === "Plays" && (
        <article>
          <HistoryList items={history} />
        </article>
      )}
      {player && section === "Games" && (
        <PlayerGames player={item} history={history} />
      )}
      {player && section === "Opponents" && (
        <PlayerOpponents player={item} history={history} />
      )}
    </div>
  );
}
