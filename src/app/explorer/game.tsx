import { useEffect, useMemo, useRef } from "react";
import {
  CalendarDays,
  Clock3,
  ExternalLink,
  Info,
  UsersRound,
} from "lucide-react";
import { dateText, emptyFilters, numberText } from "@/domain/workspace";
import { byFrequency, type Game, type Play } from "@/domain/preview";
import { gameProfile, type GameProfile as Data } from "@/domain/game";
import { appearances, chronological, contest } from "@/domain/contests";
import { winsText } from "@/domain/analytics";
import { categoryLabel, type Community } from "@/domain/rankings";
import { validId } from "@/domain/catalog";
import { Results } from "../analytics";
import Scores from "../analytics/scores";
import { Evidence, Meter, useFormat } from "../analytics/shared";
import { useAmounts } from "../collection/purchases";
import { GameMatch } from "../discover/matches";
import { communityOf, useCatalog } from "../discover/catalog";
import { EmptyState, SectionTabs, StatRow, type Stat } from "../ui";
import { profileSections } from "../use-navigation";
import { Art } from "../art";
import { Ranking } from "./profile";
import { HistoryList, LinkTo, duration, useExplorer } from "./shared";

// "5 weeks ago" for a day in the past. Both values are calendar days.
function ago(day: string, today: string) {
  const days = Math.round(
    (Date.parse(today.slice(0, 10)) - Date.parse(day.slice(0, 10))) / 86400000,
  );
  const some = (n: number, unit: string) =>
    n + " " + unit + (n === 1 ? "" : "s") + " ago";
  if (days <= 0) return "Today";
  if (days === 1) return "Yesterday";
  if (days < 14) return some(days, "day");
  if (days < 63) return some(Math.round(days / 7), "week");
  if (days < 730) return some(Math.round(days / 30.44), "month");
  return some(Math.floor(days / 365.25), "year");
}
const ratingHelp =
  "The rating that you gave this game in the BG Stats app. It comes from your import and is not the BGG rating.";
const plural = (n: number, unit: string) =>
  n + " " + unit + (n === 1 ? "" : "s");

function Hero({
  game,
  data,
  bgg,
}: {
  game: Game;
  data: Data;
  bgg?: Community;
}) {
  const { prefs } = useExplorer(),
    { num } = useFormat();
  const kinds = [
    game.base && "Base game",
    game.expansion && "Expansion",
    game.cooperative && "Cooperative",
    game.year,
  ].filter(Boolean);
  const status = [...new Set(game.copies?.flatMap((c) => c.status))];
  const ratings = [
    game.rating && { label: "My rating", value: game.rating },
    bgg?.average && { label: "BGG average", value: num(bgg.average) },
    bgg?.rank && {
      label: "BGG rank",
      value: "#" + numberText(bgg.rank, prefs),
    },
    ...Object.entries(bgg?.categories ?? {}).map(([key, rank]) => ({
      label: categoryLabel(key) + " rank",
      value: "#" + numberText(rank, prefs),
    })),
  ].filter((r) => !!r);
  return (
    <article className="game-hero">
      <div className="game-hero-backdrop" aria-hidden="true">
        <Art game={game} large />
      </div>
      <Art game={game} large />
      <div className="game-hero-body">
        <div className="game-hero-top">
          <h2>{kinds.join(" · ") || "Game"}</h2>
          {status.map((s) => (
            <span
              key={s}
              className={"status-badge" + (s === "Owned" ? " owned" : "")}
            >
              {s}
            </span>
          ))}
        </div>
        <p>{game.designers || "Designer unknown"}</p>
        <div className="facts">
          {game.playerRange && (
            <span>
              <UsersRound aria-hidden="true" /> {game.playerRange} players
            </span>
          )}
          {(game.timeRange || data.time.mean !== undefined) && (
            <span>
              <Clock3 aria-hidden="true" />{" "}
              {[
                game.timeRange && game.timeRange + " min",
                data.time.mean !== undefined &&
                  "your average " + duration(Math.round(data.time.mean)),
              ]
                .filter(Boolean)
                .join(" · ")}
            </span>
          )}
          {game.age && <span>Age {game.age}+</span>}
          {data.first && (
            <span>
              <CalendarDays aria-hidden="true" /> First played{" "}
              {dateText(data.first.date, prefs)}
            </span>
          )}
        </div>
        {!!ratings.length && (
          <dl className="game-ratings">
            {ratings.map((r) => (
              <div key={r.label}>
                <dt>
                  {r.label}
                  {r.label === "My rating" && (
                    <span
                      className="info"
                      tabIndex={0}
                      role="img"
                      aria-label={ratingHelp}
                      title={ratingHelp}
                    >
                      <Info size={13} aria-hidden="true" />
                    </span>
                  )}
                </dt>
                <dd>{r.value}</dd>
              </div>
            ))}
          </dl>
        )}
      </div>
    </article>
  );
}

function useStats(game: Game, data: Data): Stat[] {
  const { prefs, today, library } = useExplorer(),
    { num, percent } = useFormat(),
    { money } = useAmounts();
  const { mine, mission, champion, scores, last } = data;
  const priced = data.copies.find((c) => c.price !== undefined);
  const paid = data.copies.find((c) => c.perPlay !== undefined);
  return [
    {
      label: "Plays",
      value: numberText(data.lifetime.length, prefs),
      note: data.narrowed
        ? numberText(data.period.length, prefs) + " in the filters"
        : data.asExpansion.length
          ? data.asExpansion.length + " as an expansion"
          : "All time",
    },
    {
      label: "Last played",
      value: last ? dateText(last.date, prefs) : "—",
      note: last ? ago(last.date, today) : "Never played",
    },
    mission
      ? {
          label: "Success rate",
          value: percent(mission.rate),
          note: winsText(mission.wins, mission.decided),
        }
      : mine
        ? {
            label: "My win rate",
            value: percent(mine.rate),
            note: winsText(mine.wins, mine.resolved),
          }
        : champion && !library.me
          ? {
              label: "Most wins",
              value: champion.player.name,
              note: winsText(champion.tally!.wins, champion.tally!.resolved),
            }
          : { label: "My win rate", value: "—", note: "No ranked plays" },
    data.myBest !== undefined
      ? {
          label: "My best score",
          value: num(data.myBest),
          note: "Average " + num(data.myAverage),
        }
      : scores.top
        ? {
            label: "Top score",
            value: num(scores.top.value),
            note: scores.top.player.name,
          }
        : {
            label: "Players",
            value: data.players.length,
            note:
              data.commonCount !== undefined
                ? "Most often " + plural(data.commonCount, "player")
                : undefined,
          },
    paid
      ? {
          label: "Cost per play",
          value: money(paid.perPlay, paid.currency, true),
          note: money(paid.price, paid.currency) + " paid",
        }
      : priced
        ? {
            label: "Price paid",
            value: money(priced.price, priced.currency),
            note: "No plays linked to this copy",
          }
        : {
            label: "Playtime",
            value: duration(data.minutes),
            note:
              data.time.mean !== undefined
                ? "Average " + duration(Math.round(data.time.mean))
                : undefined,
          },
  ];
}

function Rows({ rows }: { rows: [string, React.ReactNode][] }) {
  return (
    <dl className="game-rows">
      {rows.map(([label, value]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}

function Record({ game, data }: { game: Game; data: Data }) {
  const { prefs, library, open } = useExplorer();
  const { mine, mission, streak } = data;
  const max = Math.max(...data.years.map((y) => y.plays), 1);
  const me = library.me;
  // The newest play that I won, alone or shared.
  const lastWin =
    me &&
    data.own.find((p) =>
      appearances([contest(p)]).some(
        (r) => r.won && r.member.player.id === me.id,
      ),
    );
  const playLink = (p: Play) => (
    <button className="link" onClick={() => open({ kind: "play", play: p })}>
      {dateText(p.date, prefs)}
    </button>
  );
  return (
    <article>
      <h2>{me && !mission ? "Your record" : "Record"}</h2>
      {!!data.years.length && (
        <>
          <h3 className="sub">Plays per year</h3>
          <div
            className="year-bars"
            role="img"
            aria-label={
              "Plays per year: " +
              data.years.map((y) => y.year + " " + y.plays).join(", ")
            }
          >
            {data.years.map((y) => (
              <div key={y.year}>
                <span>{y.year}</span>
                <i>
                  <b style={{ width: (y.plays / max) * 100 + "%" }} />
                </i>
                <strong>{plural(y.plays, "play")}</strong>
              </div>
            ))}
          </div>
        </>
      )}
      <Rows
        rows={[
          ["Total playtime", duration(data.minutes)],
          ...(mission
            ? ([
                ["Wins", mission.wins],
                ["Losses", mission.losses],
                ...(mission.unknown
                  ? ([["Unknown result", mission.unknown]] as [
                      string,
                      React.ReactNode,
                    ][])
                  : []),
                ["Longest win streak", plural(mission.best, "play")],
              ] as [string, React.ReactNode][])
            : mine
              ? ([
                  ["Wins", winsText(mine.wins, mine.resolved)],
                  ...(mine.shared
                    ? ([["Shared wins", mine.shared]] as [
                        string,
                        React.ReactNode,
                      ][])
                    : []),
                  [
                    "Current win streak",
                    plural(streak?.current.length ?? 0, "play"),
                  ],
                  [
                    "Longest win streak",
                    plural(streak?.best.length ?? 0, "play"),
                  ],
                  ["Last win", lastWin ? playLink(lastWin) : "—"],
                ] as [string, React.ReactNode][])
              : []),
          ...(data.asExpansion.length
            ? ([
                [
                  "Plays as an expansion",
                  <Evidence
                    key="e"
                    full
                    title={game.name + " · as an expansion"}
                    rows={data.asExpansion}
                  />,
                ],
              ] as [string, React.ReactNode][])
            : []),
        ]}
      />
    </article>
  );
}

function AtTheTable({ data }: { data: Data }) {
  const { update, library } = useExplorer();
  const places = byFrequency(data.lifetime, (p) => (p.place ? [p.place] : []));
  return (
    <article>
      <div className="heading">
        <h2>At the table</h2>
        {data.players.length > 6 && (
          <button
            className="link"
            onClick={() => update({ section: "Players" })}
          >
            All {data.players.length} players
          </button>
        )}
      </div>
      {!data.players.length && <p>No identified players.</p>}
      <div className="table-players">
        {data.players.slice(0, 6).map(({ player, plays, tally }) => (
          <div key={player.id}>
            <LinkTo kind="players" item={player}>
              {player.name}
              {library.me?.id === player.id ? " · You" : ""}
            </LinkTo>
            <span>{plural(plays.length, "play")}</span>
            {tally ? <Meter rate={tally.rate} /> : <span>—</span>}
          </div>
        ))}
      </div>
      <p className="table-notes">
        {data.commonCount !== undefined && (
          <>Most often played with {plural(data.commonCount, "player")}. </>
        )}
        {!!places.length && (
          <>
            Played at{" "}
            {places.slice(0, 3).map(({ item, count }, i) => (
              <span key={item.id}>
                {i > 0 && ", "}
                <LinkTo kind="locations" item={item} /> ({count})
              </span>
            ))}
            .
          </>
        )}
      </p>
    </article>
  );
}

function Records({ data }: { data: Data }) {
  const { update, open, prefs } = useExplorer(),
    { num } = useFormat();
  const { scores, time, longest } = data;
  if (!scores.count && time.mean === undefined) return null;
  const play = (p: Play, text: string) => (
    <button className="link" onClick={() => open({ kind: "play", play: p })}>
      {text}
    </button>
  );
  return (
    <article>
      <div className="heading">
        <h2>Records</h2>
        {!!scores.count && (
          <button
            className="link"
            onClick={() => update({ section: "Scores" })}
          >
            All score statistics
          </button>
        )}
      </div>
      <Rows
        rows={[
          ...(scores.top
            ? ([
                [
                  "Top score",
                  <>
                    <b>{num(scores.top.value)}</b> · {scores.top.player.name} ·{" "}
                    {play(
                      scores.top.play,
                      dateText(scores.top.play.date, prefs),
                    )}
                  </>,
                ],
                ["Average score", num(scores.average)],
                ["Average winning score", num(scores.averageWinning)],
              ] as [string, React.ReactNode][])
            : []),
          ...(time.mean !== undefined
            ? ([
                [
                  "Average time",
                  duration(Math.round(time.mean)) +
                    " · " +
                    plural(time.timed, "timed play"),
                ],
              ] as [string, React.ReactNode][])
            : []),
          ...(longest
            ? ([
                [
                  "Longest play",
                  <>
                    {duration(longest.minutes)} ·{" "}
                    {play(longest, dateText(longest.date, prefs))}
                  </>,
                ],
              ] as [string, React.ReactNode][])
            : []),
        ]}
      />
    </article>
  );
}

function Copies({ data, game }: { data: Data; game: Game }) {
  const { prefs, view } = useExplorer(),
    { money } = useAmounts();
  const picked = useRef<HTMLElement>(null);
  // A link to one copy opens the page at that copy.
  useEffect(() => {
    picked.current?.scrollIntoView({ block: "center" });
  }, [view.expandedCopy]);
  if (!data.copies.length) return null;
  const many = data.copies.length > 1;
  return (
    <article className="copies">
      <h2>{many ? "Your copies" : "Your copy"}</h2>
      {data.copies.map((c) => {
        const { copy } = c;
        const on = view.expandedCopy === copy.uuid;
        const rows = (
          [
            ["Acquired", copy.acquired && dateText(copy.acquired, prefs)],
            ["Price paid", c.price !== undefined && money(c.price, c.currency)],
            [
              "Cost per play",
              c.perPlay !== undefined && money(c.perPlay, c.currency, true),
            ],
            [
              "Cost per hour",
              c.perHour !== undefined && money(c.perHour, c.currency, true),
            ],
            [
              "Linked plays",
              !!c.linked.length && (
                <Evidence
                  full
                  title={game.name + " · plays with this copy"}
                  rows={c.linked}
                />
              ),
            ],
            ["Publishers", copy.publishers],
            ["Languages", copy.languages],
            ["BGG version", copy.versionId],
          ] as [string, React.ReactNode][]
        )
          // A field without a value does not show.
          .filter(([, value]) => value);
        return (
          <section
            key={copy.uuid}
            ref={on ? picked : undefined}
            className={"copy" + (on ? " picked" : "")}
          >
            <h3>
              {many && "Copy " + c.index + " · "}
              {copy.edition ?? "Unknown edition"}
              {copy.year && " (" + copy.year + ")"}
              {copy.status.map((s) => (
                <span
                  key={s}
                  className={"status-badge" + (s === "Owned" ? " owned" : "")}
                >
                  {s}
                </span>
              ))}
            </h3>
            {rows.length ? <Rows rows={rows} /> : <p>No details recorded.</p>}
          </section>
        );
      })}
    </article>
  );
}

// From the uploaded BGG rank file. Kept apart from your own rating. The
// correction table is a tool, so it stays closed until the user needs it.
function BoardGameGeek({ game }: { game: Game }) {
  const { prefs } = useExplorer(),
    { num } = useFormat();
  const catalog = useCatalog();
  const record = catalog.data.records.find((r) => r.uuid === game.uuid);
  const bgg = record?.community,
    facts = record?.facts;
  // A local match replaces the ID from the import.
  const id = record ? record.id : game.bggId;
  const ranked = bgg?.history.filter((h) => h.rank) ?? [];
  const first = ranked[0],
    last = ranked.at(-1);
  // A lower rank number is a better rank.
  const moved = first && last && first !== last ? first.rank! - last.rank! : 0;
  const rank = (n: number) => "#" + numberText(n, prefs);
  // Without a rank file, use the newest rank of each category from BGG.
  const live = new Map<string, { rank: number; observedAt: string }>();
  for (const r of bgg ? [] : (record?.ranks ?? []))
    if (
      !live.has(r.category) ||
      live.get(r.category)!.observedAt < r.observedAt
    )
      live.set(r.category, r);
  const average = bgg?.average ?? facts?.rating;
  type Row = [string, React.ReactNode];
  const rows = (
    [
      ["Overall rank", bgg && (bgg.rank ? rank(bgg.rank) : "Not ranked")],
      ...Object.entries(bgg?.categories ?? {}).map(
        ([key, r]) => [categoryLabel(key) + " rank", rank(r)] as Row,
      ),
      ...[...live].map(
        ([category, r]) => [category + " rank", rank(r.rank)] as Row,
      ),
      ["Average rating", average && num(average)],
      ["Geek rating", bgg?.bayesAverage && num(bgg.bayesAverage)],
      ["Number of ratings", bgg && numberText(bgg.usersRated, prefs)],
      ["Complexity", facts?.weight && num(facts.weight) + " of 5"],
      [
        "Rank change",
        first &&
          last &&
          first !== last &&
          (moved > 0
            ? "Up " + moved + " places"
            : moved < 0
              ? "Down " + -moved + " places"
              : "No change") +
            " from " +
            rank(first.rank!) +
            " on " +
            dateText(first.observedOn, prefs),
      ],
      ["Categories", facts?.categories.join(", ")],
      ["Mechanics", facts?.mechanics.join(", ")],
      ["Rank data of", bgg && dateText(bgg.observedOn, prefs)],
    ] as Row[]
  ).filter(([, value]) => value);
  return (
    <article className="bgg">
      <div className="heading">
        <h2>BoardGameGeek</h2>
        {validId(id) && (
          <a
            className="link"
            href={"https://boardgamegeek.com/boardgame/" + id}
            target="_blank"
            rel="noreferrer noopener"
          >
            Open on BGG <ExternalLink size={14} aria-hidden="true" />
          </a>
        )}
      </div>
      <Rows
        rows={[
          ["BGG ID", validId(id) ? id : "No match"],
          ...(record?.manual ? ([["Match", "Set by you"]] as Row[]) : []),
          ...rows,
        ]}
      />
      {!bgg && (
        <p className="table-notes">
          {catalog.data.rankFile
            ? "This game is not in the BGG rank file."
            : "Ranks and the number of ratings show after you upload a BGG rank file in Settings."}
        </p>
      )}
      <details>
        <summary>Correct the BGG match</summary>
        <GameMatch game={game} data={catalog} />
      </details>
    </article>
  );
}

function Players({ plays }: { plays: Play[] }) {
  const rows = appearances(plays.map(contest).filter((c) => c.sides.length));
  if (!rows.length)
    return (
      <EmptyState title="No competitive results">
        Win rates need plays with two or more identified players and a recorded
        winner or ranking. Co-op results are in Insights › Co-op.
      </EmptyState>
    );
  return <Results rows={rows} teams={false} merged />;
}

export function GameProfile({ game }: { game: Game }) {
  const { all, plays, prefs, view, update, library } = useExplorer();
  const data = useMemo(
    () => gameProfile(game, all, plays, library.me, prefs.timeZone),
    [game, all, plays, library.me, prefs.timeZone],
  );
  const stats = useStats(game, data);
  const catalog = useCatalog();
  const bgg = game.uuid
    ? communityOf(catalog).community.get(game.uuid)
    : undefined;
  const tabs = profileSections.games;
  // A stored view can name a tab that no longer exists.
  const section = tabs.includes(view.section) ? view.section : "Overview";
  const own = data.period.filter((p) => p.game.id === game.id);
  const used = byFrequency(data.own, (p) => p.expansions ?? []),
    hosts = byFrequency(data.asExpansion, (p) => [p.game]);
  if (!data.lifetime.length)
    return (
      <div className="detail-stack game-page">
        <Hero game={game} data={data} bgg={bgg} />
        <EmptyState title="No plays recorded">
          Statistics show here after the first play of this game.
        </EmptyState>
        <div className="game-grid">
          <Copies game={game} data={data} />
          <BoardGameGeek game={game} />
        </div>
      </div>
    );
  return (
    <div className="detail-stack game-page">
      <Hero game={game} data={data} bgg={bgg} />
      <StatRow stats={stats} />
      <SectionTabs
        name="Details"
        options={tabs}
        selected={section}
        set={(section) => update({ section, index: 0 })}
      >
        {data.narrowed && (
          <p className="filter-note">
            {section === "Overview"
              ? "Overview shows the lifetime history."
              : "Filters: " +
                data.period.length +
                " of " +
                plural(data.lifetime.length, "play") +
                "."}{" "}
            <button
              className="link"
              onClick={() =>
                update({ filters: emptyFilters(), drill: undefined })
              }
            >
              Clear filters
            </button>
          </p>
        )}
      </SectionTabs>
      {section === "Overview" && (
        <>
          <div className="game-grid">
            <Record game={game} data={data} />
            <AtTheTable data={data} />
            <Records data={data} />
            <article>
              <div className="heading">
                <h2>Recent plays</h2>
                {data.lifetime.length > 5 && (
                  <button
                    className="link"
                    onClick={() => update({ section: "Plays" })}
                  >
                    View all
                  </button>
                )}
              </div>
              <HistoryList items={data.lifetime.slice(0, 5)} />
            </article>
          </div>
          <div className="game-grid">
            <Copies game={game} data={data} />
            <BoardGameGeek game={game} />
            {!!used.length && (
              <Ranking title="Expansions used" kind="games" items={used} />
            )}
            {!!hosts.length && (
              <Ranking title="Used with" kind="games" items={hosts} />
            )}
          </div>
        </>
      )}
      {section === "Plays" && (
        <article>
          <HistoryList items={data.period} />
        </article>
      )}
      {section === "Players" && <Players plays={own} />}
      {section === "Scores" &&
        (own.length ? (
          <div className="detail-stack analytics">
            <Scores
              key={game.id}
              plays={chronological(own, prefs.timeZone).map((r) => r.play)}
            />
          </div>
        ) : (
          <EmptyState title="No plays of this game in the filters" />
        ))}
    </div>
  );
}
