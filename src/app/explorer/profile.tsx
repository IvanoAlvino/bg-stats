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
import { Art } from "../art";
import {
  Favorite,
  LinkTo,
  Switch,
  HistoryList,
  duration,
  useExplorer,
} from "./shared";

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

function Records({ history, game }: { history: Play[]; game: Game }) {
  const { open, prefs } = useExplorer();
  const base = history.filter((p) => p.game.id === game.id);
  const scored = base.flatMap(
    (play) =>
      play.results?.flatMap((r) =>
        !r.npc && r.score && /^[+-]?\d+(?:\.\d+)?$/.test(r.score)
          ? [{ play, player: r.player, score: r.score }]
          : [],
      ) ?? [],
  );
  scored.sort((a, b) => Number(b.score) - Number(a.score));
  const timed = base
    .filter((p) => p.minutes)
    .sort((a, b) => b.minutes - a.minutes);
  const roles = new Map<string, number>();
  for (const p of base) {
    for (const role of new Set(p.results?.map((r) => r.role)))
      if (role) roles.set(role, (roles.get(role) ?? 0) + 1);
  }
  return (
    <div className="profile-pair">
      <article>
        <h2>Recorded scores</h2>
        <p>
          {scored.length} numeric participant scores in {base.length} primary
          plays. Expansion uses excluded.
        </p>
        {scored.length > 0 && (
          <div className="ranking">
            {[scored[0], scored.at(-1)!].map((r, i) => (
              <div key={i}>
                <button
                  className="link"
                  onClick={() => open({ kind: "play", play: r.play })}
                >
                  {i ? "Lowest" : "Highest"} · {r.player.name}
                </button>
                <strong>{r.score}</strong>
              </div>
            ))}
          </div>
        )}
        {timed.length > 0 && (
          <div className="ranking">
            <div>
              <button
                className="link"
                onClick={() => open({ kind: "play", play: timed[0] })}
              >
                Longest · {dateText(timed[0].date, prefs)}
              </button>
              <strong>{duration(timed[0].minutes)}</strong>
            </div>
          </div>
        )}
      </article>
      <article>
        <h2>Roles and factions</h2>
        {roles.size ? (
          <div className="ranking">
            {[...roles].map(([role, count]) => (
              <div key={role}>
                {role}
                <span>{count} plays</span>
              </div>
            ))}
          </div>
        ) : (
          <p>No roles recorded for these plays.</p>
        )}
      </article>
    </div>
  );
}

export function Profile({ item, kind }: { item: Player; kind: Dimension }) {
  const { plays, prefs, view, update, library, analyze } = useExplorer();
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
  const wins = history.filter((p) => p.winners.some((v) => v.id === item.id));
  const { section } = view;
  const tabs = game
    ? ["Overview", "Plays", "Scoring", "Expansions", "Copies"]
    : ["Overview", "Plays"];
  const last = history[0],
    first = history.at(-1);
  const players = byFrequency(history, (p) =>
    p.players.filter((v) => !player || v.id !== item.id),
  );
  return (
    <div className="detail-stack">
      <article className="identity">
        {game ? (
          <Art game={game} />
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
                  game.rating && "Source rating " + game.rating,
                  ...new Set(game.copies?.flatMap((c) => c.status)),
                ]
                  .filter(Boolean)
                  .map((v) => (
                    <span key={v}>{v}</span>
                  ))}
              </div>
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
          {(game || player) && (
            <button
              className="link"
              onClick={() =>
                analyze(
                  game ? { analysisGame: game.id } : { focusPlayer: item.id },
                )
              }
            >
              {game ? "Game analytics" : "Compare players"} →
            </button>
          )}
          {first && last && (
            <p>
              {dateText(first.date, prefs)} – {dateText(last.date, prefs)}
            </p>
          )}
        </div>
        {game && <Favorite game={game} />}
      </article>
      <div className="profile-stats">
        {(
          [
            ["Matching plays", numberText(stats.plays, prefs)],
            ["Playtime", duration(stats.minutes)],
            [
              game ? "As expansion" : "Games",
              game
                ? history.filter((p) => p.game.id !== game.id).length
                : stats.games,
            ],
            [
              player ? "Recorded wins" : "Players",
              player ? wins.length : stats.players,
            ],
          ] as const
        ).map(([label, value]) => (
          <article key={label}>
            <small>{label}</small>
            <b>{value}</b>
          </article>
        ))}
      </div>
      <Switch
        name="Details"
        options={tabs}
        selected={section}
        set={(section) => update({ section })}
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
      {game && section === "Scoring" && (
        <Records game={game} history={history} />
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
