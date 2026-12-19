import { MapPin } from "lucide-react";
import { type Dimension, dateText, numberText } from "@/domain/workspace";
import { byFrequency, totals, type Play, type Player } from "@/domain/preview";
import type { ReactNode } from "react";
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
import { Evidence, Meter, Table, useFormat } from "../analytics/shared";
import { EmptyState, SectionTabs, StatRow } from "../ui";
import { profileSections } from "../use-navigation";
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
  const line = (label: ReactNode, plays: Play[], t?: Tally, last?: Play) => (
    <>
      <td>
        <Evidence title={player.name + " · plays"} rows={plays} />
      </td>
      <td>{t?.wins ?? 0}</td>
      <td>
        <Meter rate={t?.rate} />
      </td>
      <td>{t ? (t.adjusted > 0 ? "+" : "") + num(t.adjusted) : "—"}</td>
      <td>{last ? dateText(last.date, prefs) : label}</td>
    </>
  );
  return (
    <article className="analytics">
      <h2>Win rate by game</h2>
      <p>
        Individual competitive plays. A shared win counts as a win. Team, co-op
        and solo plays count in Plays only. Select a game to compare all its
        players.
      </p>
      <Table
        name="Win rate by game"
        labels={[
          "Game",
          "Plays",
          "Wins",
          "Win rate",
          "Adjusted wins",
          "Last played",
        ]}
      >
        <tr className="total-row">
          <th>All games</th>
          {line("—", history, total.resolved ? total : undefined, history[0])}
        </tr>
        {games.map((plays) => {
          const game = plays[0].game;
          return (
            <tr key={game.id}>
              <th>
                <button
                  className="link"
                  onClick={() =>
                    open({ kind: "games", item: game }, undefined, "Players")
                  }
                >
                  {game.name}
                </button>
              </th>
              {line("—", plays, rates.get(game.id)?.total, plays[0])}
            </tr>
          );
        })}
      </Table>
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
      <Table
        name="Opponents"
        labels={[
          "Opponent",
          "Meetings",
          "Ahead",
          "Tied",
          "Behind",
          "Finished ahead",
        ]}
      >
        {rows.map(({ o, m }) => (
          <tr key={o.id}>
            <th>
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
                {o.name}
              </button>
            </th>
            <td>
              <Evidence
                title={player.name + " vs " + o.name}
                rows={m.meetings}
              />
            </td>
            <td>{m.ahead}</td>
            <td>{m.ties}</td>
            <td>{m.behind}</td>
            <td>
              <Meter rate={m.rate} />
            </td>
          </tr>
        ))}
      </Table>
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
  const { plays, prefs, view, update, library } = useExplorer(),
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
        <i className="avatar">{player ? item.name.slice(0, 1) : <MapPin />}</i>
        <div className="flex-1">
          <h2>
            {player
              ? library.me?.id === item.id
                ? "Your profile"
                : "Player"
              : "Location"}
          </h2>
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
