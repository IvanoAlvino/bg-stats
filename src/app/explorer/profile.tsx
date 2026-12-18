import { MapPin } from "lucide-react";
import { type Dimension, dateText, numberText } from "@/domain/workspace";
import {
  byFrequency,
  totals,
  type Game,
  type Play,
  type Player,
} from "@/domain/preview";
import { gamesIn } from "@/domain/explorer";
import type { ReactNode } from "react";
import {
  appearances,
  chronological,
  comparison,
  contest,
  groupBy,
  individual,
  tally,
  winRates,
  type Tally,
} from "@/domain/contests";
import { Results } from "../analytics";
import Scores from "../analytics/scores";
import { Evidence, Meter, Table, useFormat } from "../analytics/shared";
import { GameMatch } from "../discover/matches";
import { communityOf, useCatalog } from "../discover/catalog";
import { categoryLabel, type Community as Data } from "@/domain/rankings";
import { EmptyState, SectionTabs, StatRow } from "../ui";
import { profileSections } from "../use-navigation";
import { Art } from "../art";
import { Favorite, LinkTo, HistoryList, duration, useExplorer } from "./shared";

function Ranking({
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

function Copies({ game, history }: { game: Game; history: Play[] }) {
  const { prefs, view, update } = useExplorer();
  const copies = game.copies ?? [];
  return (
    <article>
      <h2>Copies and editions</h2>
      {!copies.length && <p>No copies in this import.</p>}
      {copies.map((c, i) => {
        const linked = history.filter((p) => p.copyUuid === c.uuid);
        return (
          <details
            key={c.uuid}
            className="copy"
            open={view.expandedCopy === c.uuid}
          >
            <summary
              onClick={(e) => {
                e.preventDefault();
                update({
                  expandedCopy:
                    view.expandedCopy === c.uuid ? undefined : c.uuid,
                });
              }}
            >
              Copy {i + 1} · {c.edition ?? "Unknown edition"}{" "}
              {c.year && "(" + c.year + ")"}
              <small>
                {c.status.join(" · ") || "No status recorded"} · {linked.length}{" "}
                linked plays
              </small>
            </summary>
            <dl>
              {[
                ["Publishers", c.publishers],
                ["Languages", c.languages],
                ["BGG version", c.versionId],
                ["Acquired", c.acquired && dateText(c.acquired, prefs)],
                [
                  "Price paid",
                  c.price != null
                    ? c.price + " " + (c.currency ?? "· currency unknown")
                    : null,
                ],
              ].map(([key, v]) => (
                <div key={key}>
                  <dt>{key}</dt>
                  <dd>{v ?? "—"}</dd>
                </div>
              ))}
            </dl>
            {linked.length > 0 && (
              <div className="copy-plays">
                <SessionLinks plays={linked} />
              </div>
            )}
          </details>
        );
      })}
    </article>
  );
}

function SessionLinks({ plays }: { plays: Play[] }) {
  const { open, prefs } = useExplorer();
  return (
    <>
      {plays.map((p) => (
        <button
          key={p.uuid}
          className="link"
          onClick={() => open({ kind: "play", play: p })}
        >
          {dateText(p.date, prefs)} · {p.game.name}
        </button>
      ))}
    </>
  );
}

function GamePlayers({ game, history }: { game: Game; history: Play[] }) {
  const contests = history.filter((p) => p.game.id === game.id).map(contest);
  const resolved = contests.filter((c) => c.sides.length);
  const rows = appearances(resolved);
  if (!rows.length)
    return (
      <EmptyState title="No competitive results">
        Win rates need plays with two or more identified players and a recorded
        winner or ranking. Co-op results are in Insights › Co-op.
      </EmptyState>
    );
  return (
    <>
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
    </>
  );
}

function GameScores({ game, history }: { game: Game; history: Play[] }) {
  const { prefs } = useExplorer();
  const plays = chronological(
    history.filter((p) => p.game.id === game.id),
    prefs.timeZone,
  ).map((r) => r.play);
  if (!plays.length)
    return <EmptyState title="No plays of this game in the selection" />;
  return (
    <div className="detail-stack analytics">
      <Scores key={game.id} plays={plays} />
    </div>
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
      <td>{t?.resolved ?? 0}</td>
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
          "Resolved",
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

// From the uploaded BGG rank file. Kept apart from your own rating.
function Community({ data }: { data: Data }) {
  const { prefs } = useExplorer();
  const n = (v: number) => numberText(Math.round(v * 100) / 100, prefs);
  const ranked = data.history.filter((h) => h.rank);
  const first = ranked[0],
    last = ranked.at(-1);
  const categories = Object.entries(data.categories);
  return (
    <p className="community">
      <strong>BGG</strong>{" "}
      {[
        data.rank ? "rank #" + numberText(data.rank, prefs) : "not ranked",
        data.average && n(data.average) + " average",
        numberText(data.usersRated, prefs) + " ratings",
        ...categories.map(
          ([k, r]) => categoryLabel(k) + " #" + numberText(r, prefs),
        ),
      ]
        .filter(Boolean)
        .join(" · ")}
      <small>
        {" "}
        · data of {dateText(data.observedOn, prefs)}
        {first && last && first !== last && (
          <>
            {" "}
            · was #{numberText(first.rank!, prefs)} on{" "}
            {dateText(first.observedOn, prefs)}
          </>
        )}
      </small>
    </p>
  );
}

export function Profile({ item, kind }: { item: Player; kind: Dimension }) {
  const { plays, prefs, view, update, library } = useExplorer(),
    { percent } = useFormat();
  const game: Game | null = kind === "games" ? item : null;
  const player = kind === "players";
  const history = plays.filter((p) =>
    game
      ? gamesIn(p).some((g) => g.id === game.id)
      : player
        ? p.players.some((v) => v.id === item.id)
        : p.place?.id === item.id,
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
  const tabs = profileSections[kind];
  const catalog = useCatalog();
  const bgg = game?.uuid
    ? communityOf(catalog).community.get(game.uuid)
    : undefined;
  const last = history[0],
    first = history.at(-1);
  const players = byFrequency(history, (p) =>
    p.players.filter((v) => !player || v.id !== item.id),
  );
  return (
    <div className="detail-stack">
      <article className="identity">
        {game ? (
          <Art game={game} large />
        ) : (
          <i className="avatar">
            {player ? item.name.slice(0, 1) : <MapPin />}
          </i>
        )}
        <div className="flex-1">
          {game ? (
            <>
              <h2>
                {[
                  game.base ? "Base game" : "",
                  game.expansion ? "Expansion" : "",
                  game.cooperative ? "Cooperative" : "",
                  game.year,
                ]
                  .filter(Boolean)
                  .join(" · ") || "Game"}
              </h2>
              <p>{game.designers || "Designer unknown"}</p>
              <div className="facts">
                {[
                  game.playerRange && game.playerRange + " players",
                  game.timeRange && game.timeRange + " min",
                  game.age && "Age " + game.age + "+",
                  game.bggId && "BGG #" + game.bggId,
                  game.rating && "My rating " + game.rating,
                  ...new Set(game.copies?.flatMap((c) => c.status)),
                ]
                  .filter(Boolean)
                  .map((v) => (
                    <span key={v}>{v}</span>
                  ))}
              </div>
              {bgg && <Community data={bgg} />}
            </>
          ) : (
            <h2>
              {player
                ? library.me?.id === item.id
                  ? "Your profile"
                  : "Player"
                : "Location"}
            </h2>
          )}
          {first && last && (
            <p>
              {dateText(first.date, prefs)} – {dateText(last.date, prefs)}
            </p>
          )}
        </div>
        {game && <Favorite game={game} />}
      </article>
      <StatRow
        stats={[
          { label: "Matching plays", value: numberText(stats.plays, prefs) },
          { label: "Playtime", value: duration(stats.minutes) },
          game
            ? {
                label: "As expansion",
                value: history.filter((p) => p.game.id !== game.id).length,
              }
            : { label: "Games", value: stats.games },
          player && mine
            ? {
                label: "Win rate",
                value: percent(mine.rate),
                note: mine.wins + " wins / " + mine.resolved + " resolved",
              }
            : { label: "Players", value: stats.players },
        ]}
      />
      <SectionTabs
        name="Details"
        options={tabs}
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
            {kind !== "games" && (
              <Ranking
                title="Games played"
                items={byFrequency(history, (p) => [p.game])}
                kind="games"
              />
            )}
            <Ranking
              title={player ? "Played with" : "Players"}
              items={players}
              kind="players"
            />
            {kind !== "locations" && (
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
      {game && section === "Players" && (
        <GamePlayers game={game} history={history} />
      )}
      {game && section === "Scores" && (
        <GameScores game={game} history={history} />
      )}
      {player && section === "Games" && (
        <PlayerGames player={item} history={history} />
      )}
      {player && section === "Opponents" && (
        <PlayerOpponents player={item} history={history} />
      )}
      {game && section === "Overview" && (
        <GameMatch game={game} data={catalog} />
      )}
      {game && section === "Copies" && <Copies game={game} history={history} />}
      {game && section === "Expansions" && (
        <div className="profile-pair">
          <Ranking
            title="Expansions used"
            kind="games"
            items={byFrequency(history, (p) =>
              p.game.id === game.id ? (p.expansions ?? []) : [],
            )}
          />
          <Ranking
            title="Used with"
            kind="games"
            items={byFrequency(history, (p) =>
              p.game.id !== game.id ? [p.game] : [],
            )}
          />
        </div>
      )}
    </div>
  );
}
