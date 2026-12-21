import { useEffect, useMemo, useRef, useState } from "react";
import { Face } from "../avatar";
import {
  CalendarDays,
  Clock3,
  Dices,
  ExternalLink,
  Info,
  Puzzle,
  UsersRound,
} from "lucide-react";
import { dateText, emptyFilters, keyFor, numberText } from "@/domain/workspace";
import {
  byFrequency,
  type Game,
  type Play,
  type Player,
} from "@/domain/preview";
import {
  gameProfile,
  gameResults,
  rating,
  type GameProfile as Data,
  type GameResults,
} from "@/domain/game";
import { chronological } from "@/domain/contests";
import { scoring } from "@/domain/scores";
import { winsText } from "@/domain/analytics";
import { categoryLabel, type Community } from "@/domain/rankings";
import { validId } from "@/domain/catalog";
import {
  ScoreFilters,
  ScoreHistory,
  ScoreSummary,
  useScoreScope,
} from "../analytics/scores";
import { Evidence, Meter, useFormat } from "../analytics/shared";
import { useAmounts } from "../collection/purchases";
import { GameMatch } from "../discover/matches";
import { communityOf, useCatalog } from "../discover/catalog";
import { EmptyState, SectionTabs, StatRow, type Stat } from "../ui";
import { DataTable, type Column } from "../ui/table";
import { Modal } from "../workspace-dialogs";
import { profileSections } from "../use-navigation";
import { Art } from "../art";
import { Ranking } from "./profile";
import {
  HistoryList,
  LinkTo,
  Switch,
  duration,
  initials,
  toneOf,
  useExplorer,
} from "./shared";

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
// The six tones of the application, for players, roles and chart slices.
const tones = 6;
const plural = (n: number, unit: string) =>
  n + " " + unit + (n === 1 ? "" : "s");

// Player counts as text: 2, 3, 4 and 6 become "2–4, 6".
function counts(list: number[]) {
  const parts: string[] = [];
  for (let i = 0; i < list.length; i++) {
    const from = list[i];
    while (list[i + 1] === list[i] + 1) i++;
    parts.push(from === list[i] ? String(from) : from + "–" + list[i]);
  }
  return parts.join(", ");
}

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
  const catalog = useCatalog();
  const [details, setDetails] = useState(false);
  // A local match replaces the ID from the import.
  const record = catalog.data.records.find((r) => r.uuid === game.uuid);
  const id = record ? record.id : game.bggId;
  const mine = rating(game);
  const used = byFrequency(data.own, (p) => p.expansions ?? []);
  const kinds = [
    game.base && "Base game",
    game.expansion && !game.base && "Expansion",
    game.cooperative && "Cooperative",
    game.year,
  ].filter(Boolean);
  const status = [...new Set(game.copies?.flatMap((c) => c.status))];
  const facts = record?.facts;
  // Without a rank file, use the newest overall rank from a BGG lookup.
  const live = record?.ranks
    ?.filter((r) => r.category === "boardgame")
    .sort((a, b) => b.observedAt.localeCompare(a.observedAt))[0]?.rank;
  const rank = bgg?.rank ?? (bgg ? undefined : live);
  const weight = facts?.weight;
  const best = facts?.bestPlayers?.length
    ? facts.bestPlayers
    : facts?.recommendedPlayers;
  type Stat = {
    label: string;
    value: React.ReactNode;
    note?: string;
    title?: string;
    meter?: number;
  };
  const ratings: Stat[] = [
    mine !== undefined && { label: "BGG rating", value: num(mine) },
    rank && {
      label: "BGG rank",
      // The BGG list of all games by rank has 100 games on each page.
      value: (
        <a
          href={
            "https://boardgamegeek.com/browse/boardgame/page/" +
            Math.ceil(rank / 100)
          }
          target="_blank"
          rel="noreferrer noopener"
        >
          {"#" + numberText(rank, prefs)}
        </a>
      ),
      title: "Overall rank on BoardGameGeek. Opens the BGG rank list.",
    },
    weight && {
      label: "Complexity",
      value: num(weight),
      note: weight < 2 ? "Light" : weight < 3.5 ? "Medium" : "Heavy",
      title: "BoardGameGeek weight, from 1 (light) to 5 (heavy)",
      meter: weight,
    },
    !!best?.length && {
      label: facts?.bestPlayers?.length ? "Best with" : "Good with",
      value: counts(best),
      note: best.length === 1 && best[0] === 1 ? "player" : "players",
      title: "From the BoardGameGeek player count poll",
    },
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
          {data.first && (
            <span>
              <CalendarDays aria-hidden="true" /> First played{" "}
              {dateText(data.first.date, prefs)}
            </span>
          )}
        </div>
        <div className="game-ratings">
          {!!ratings.length && (
            <dl>
              {ratings.map((r) => (
                <div key={r.label} title={r.title}>
                  <dt>{r.label}</dt>
                  <dd>
                    {r.value}
                    {r.note && <small> {r.note}</small>}
                  </dd>
                  {r.meter !== undefined && (
                    <span className="weight-meter" aria-hidden="true">
                      {[1, 2, 3, 4, 5].map((n) => (
                        <i
                          key={n}
                          style={
                            {
                              "--fill":
                                Math.round(
                                  Math.min(1, Math.max(0, r.meter! - n + 1)) *
                                    100,
                                ) + "%",
                            } as React.CSSProperties
                          }
                        />
                      ))}
                    </span>
                  )}
                </div>
              ))}
            </dl>
          )}
          <div className="hero-actions">
            {validId(id) && (
              <a
                className="hero-action"
                href={"https://boardgamegeek.com/boardgame/" + id}
                target="_blank"
                rel="noreferrer noopener"
              >
                BGG <ExternalLink size={14} aria-hidden="true" />
              </a>
            )}
            <button
              className="hero-action round"
              aria-label="BGG details and match"
              title="BGG details and match"
              onClick={() => setDetails(true)}
            >
              <Info size={15} aria-hidden="true" />
            </button>
            {!!used.length && <Expansions items={used} />}
          </div>
        </div>
      </div>
      {details && <BoardGameGeek game={game} close={() => setDetails(false)} />}
    </article>
  );
}

/** The expansions used with this game, in a list that opens below the button. */
function Expansions({ items }: { items: { item: Game; count: number }[] }) {
  const button = useRef<HTMLButtonElement>(null),
    panel = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState({ top: 0, left: 0 });
  const [shown, setShown] = useState(false);
  // The list is in the top layer, so the header does not cut it. It has a
  // fixed position: it closes when the page moves.
  useEffect(() => {
    if (!shown) return;
    const close = (e: Event) => {
      if (!panel.current?.contains(e.target as Node))
        panel.current?.hidePopover();
    };
    window.addEventListener("scroll", close, true);
    window.addEventListener("resize", close);
    return () => {
      window.removeEventListener("scroll", close, true);
      window.removeEventListener("resize", close);
    };
  }, [shown]);
  const toggle = () => {
    const box = button.current!.getBoundingClientRect();
    const width = Math.min(340, window.innerWidth - 24);
    setAt({
      top: box.bottom + 8,
      // The right edges of the list and the button are on one line.
      left: Math.max(
        12,
        Math.min(box.right - width, window.innerWidth - width - 12),
      ),
    });
    panel.current!.togglePopover();
  };
  return (
    <>
      <button
        ref={button}
        className="hero-action"
        aria-haspopup="true"
        aria-expanded={shown}
        onClick={toggle}
      >
        <Puzzle size={14} aria-hidden="true" /> Expansions
        <b>{items.length}</b>
      </button>
      <div
        ref={panel}
        popover="auto"
        className="expansion-list"
        style={at}
        onToggle={(e) => setShown(e.newState === "open")}
      >
        <h3>Expansions used</h3>
        <ul>
          {items.map(({ item, count }) => (
            <li key={item.id}>
              <Art game={item} />
              <LinkTo kind="games" item={item} />
              <span>{plural(count, "play")}</span>
            </li>
          ))}
        </ul>
      </div>
    </>
  );
}

/** Plays for each number of players. A slice selects that number. */
function Counts({ data }: { data: Data }) {
  const { view, update } = useExplorer();
  const total = data.counts.reduce((n, c) => n + c.plays, 0);
  const picked = data.counts.some((c) => c.players === view.scorePlayers)
    ? view.scorePlayers
    : undefined;
  const pick = (n: number) =>
    update({ scorePlayers: n === picked ? undefined : n });
  let start = 0;
  return (
    <div className="count-chart">
      <svg
        viewBox="0 0 42 42"
        role="img"
        aria-label="Plays by number of players"
      >
        {data.counts.map((c, i) => {
          const share = (c.plays / total) * 100;
          // A small gap divides two slices.
          const dash = Math.max(
            share - (data.counts.length > 1 ? 1.2 : 0),
            0.5,
          );
          // The circle starts at 3 o'clock. The offset moves the start to
          // 12 o'clock, then to the end of the slice before.
          const offset = 25 - start;
          start += share;
          return (
            <circle
              key={c.players}
              className={
                "tone-" +
                (i % tones) +
                (picked !== undefined && picked !== c.players ? " dim" : "")
              }
              cx="21"
              cy="21"
              r="15.915"
              pathLength="100"
              // Dash and gap are 100 together, so the pattern repeats and a
              // slice that crosses the start of the circle shows in full.
              strokeDasharray={dash + " " + (100 - dash)}
              strokeDashoffset={offset}
              onClick={() => pick(c.players)}
            >
              <title>
                {plural(c.players, "player")}: {plural(c.plays, "play")}
              </title>
            </circle>
          );
        })}
      </svg>
      <ul>
        {data.counts.map((c, i) => (
          <li key={c.players}>
            <button
              className={"tone-" + (i % tones)}
              aria-pressed={picked === c.players}
              title={
                "Show the statistics of plays with " +
                plural(c.players, "player")
              }
              onClick={() => pick(c.players)}
            >
              <i aria-hidden="true" />
              {c.players}p<b>{c.plays}</b>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

function useStats(game: Game, data: Data): Stat[] {
  const { prefs, today } = useExplorer(),
    { money } = useAmounts();
  const { last } = data;
  const priced = data.copies.find((c) => c.price !== undefined);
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
    priced
      ? {
          label: "Price",
          value: money(priced.price, priced.currency),
          note:
            priced.perPlay !== undefined
              ? money(priced.perPlay, priced.currency, true) + " per play"
              : "No plays linked to this copy",
        }
      : {
          label: "Playtime",
          value: duration(data.minutes),
          note:
            data.time.mean !== undefined
              ? "Average " + duration(Math.round(data.time.mean))
              : undefined,
        },
    ...(data.counts.length
      ? [{ label: "Player counts", body: <Counts data={data} /> }]
      : []),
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
  const { prefs, library, open, inspect } = useExplorer();
  const { mine, mission, streak, lastWin, time, longest } = data;
  const max = Math.max(...data.years.map((y) => y.plays), 1);
  const me = library.me;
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
          <div className="year-bars" role="group" aria-label="Plays per year">
            {data.years.map((y) => (
              <div key={y.year}>
                <span>{y.year}</span>
                <i>
                  <b style={{ width: (y.plays / max) * 100 + "%" }} />
                </i>
                {y.plays ? (
                  // The number opens the plays of this game in that year.
                  <button
                    className="link"
                    title={"Show the plays of " + y.year}
                    onClick={() =>
                      inspect(
                        game.name + " · " + y.year,
                        data.lifetime.filter((p) => p.date.startsWith(y.year)),
                        { ...emptyFilters(y.year), games: [keyFor(game)] },
                      )
                    }
                  >
                    {plural(y.plays, "play")}
                  </button>
                ) : (
                  <strong>{plural(y.plays, "play")}</strong>
                )}
              </div>
            ))}
          </div>
        </>
      )}
      <Rows
        rows={[
          ["Total playtime", duration(data.minutes)],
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
                    {duration(longest.minutes)} · {playLink(longest)}
                  </>,
                ],
              ] as [string, React.ReactNode][])
            : []),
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
                  ["Current win streak", plural(streak?.current ?? 0, "play")],
                  ["Longest win streak", plural(streak?.best ?? 0, "play")],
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

/**
 * Each location where the game was played. A location opens its page at
 * the Plays tab, with only this game in the filters, so the list has the
 * plays that the card counts.
 */
function Locations({
  game,
  places,
}: {
  game: Game;
  places: ReturnType<typeof byFrequency<Player>>;
}) {
  const { open } = useExplorer();
  return (
    <article>
      <h2>Locations</h2>
      <div className="ranking">
        {places.map(({ item, count }) => (
          <div key={item.id}>
            <button
              className="link entity"
              title={"Show the plays of " + game.name + " at " + item.name}
              onClick={() =>
                open(
                  { kind: "locations", item },
                  { ...emptyFilters(), games: [keyFor(game)] },
                  "Plays",
                )
              }
            >
              {item.name}
            </button>
            <span>{plural(count, "play")}</span>
          </div>
        ))}
      </div>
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

// The BGG facts of the game and the tool to correct the match, in a dialog.
// The facts come from the uploaded BGG rank file and from BGG lookups.
function BoardGameGeek({ game, close }: { game: Game; close: () => void }) {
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
  const inLibrary = new Set(catalog.data.records.map((r) => r.id));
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
        "Best with",
        !!facts?.bestPlayers?.length &&
          facts.bestPlayers.join(", ") + " players",
      ],
      [
        "Recommended with",
        !!facts?.recommendedPlayers?.length &&
          facts.recommendedPlayers.join(", ") + " players",
      ],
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
      ["Families", facts?.families?.join(", ")],
      ["Rank data of", bgg && dateText(bgg.observedOn, prefs)],
    ] as Row[]
  ).filter(([, value]) => value);
  return (
    <Modal title="BoardGameGeek" close={close} wide>
      <div className="bgg">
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
        {facts?.description && (
          <details>
            <summary>Description</summary>
            <p className="bgg-text">{facts.description}</p>
          </details>
        )}
        {!!facts?.expansions?.length && (
          <details>
            <summary>Expansions on BGG · {facts.expansions.length}</summary>
            <ul className="bgg-list">
              {facts.expansions.map((e) => (
                <li key={e.id}>
                  <a
                    className="link"
                    href={"https://boardgamegeek.com/boardgame/" + e.id}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    {e.name}
                  </a>
                  {inLibrary.has(e.id) && <small> · In your library</small>}
                </li>
              ))}
            </ul>
          </details>
        )}
        {(bgg || facts) && (
          <p className="table-notes">
            <a
              className="link"
              href={
                validId(id)
                  ? "https://boardgamegeek.com/boardgame/" + id
                  : "https://boardgamegeek.com"
              }
              target="_blank"
              rel="noopener noreferrer"
            >
              Data from BoardGameGeek
            </a>
            {record?.observedAt &&
              " · Details of " +
                dateText(record.observedAt.slice(0, 10), prefs)}
          </p>
        )}
        <details>
          <summary>Correct the BGG match</summary>
          <GameMatch game={game} data={catalog} />
        </details>
      </div>
    </Modal>
  );
}

type PlayerRow = GameResults["players"][number];
type RoleRow = GameResults["roles"][number];
// One row of the Player + Role table: a player, or one role of a player.
type Line = { player: PlayerRow; role?: RoleRow };
const resultTabs = ["Player", "Role", "Player + Role"] as const;

/** Wins, win rate and scores, for each player, each role, or both. */
function ResultsCard({ plays, game }: { plays: Play[]; game: Game }) {
  const { num, percent } = useFormat(),
    { open } = useExplorer();
  const results = useMemo(() => gameResults(plays, game), [plays, game]);
  const [tab, setTab] = useState<(typeof resultTabs)[number]>("Player");
  const shown = results.roles.length ? tab : "Player";
  // A role has the same color in each table.
  const tone = new Map(
    results.roles
      .map((r) => r.role)
      .sort((a, b) => a.localeCompare(b, "en"))
      .map((role, i) => [role, i % tones]),
  );
  type Figures = Omit<RoleRow, "role">;
  const heading = (
    <div className="heading">
      <h2>Results</h2>
      {!!results.roles.length && (
        <Switch
          name="Results by"
          options={[...resultTabs]}
          selected={shown}
          set={(v) => setTab(v as typeof tab)}
        />
      )}
    </div>
  );
  // The number of wins opens the list of the plays won.
  const wins = (f: Figures, title: string) =>
    f.resolved ? (
      <>
        <Evidence title={title + " · wins"} rows={f.won}>
          {f.wins}
        </Evidence>{" "}
        <small>of {f.resolved}</small>
      </>
    ) : (
      "—"
    );
  const name = (p: PlayerRow) => (
    <span className="who">
      <i className={"tone-" + toneOf(p.player)} aria-hidden="true">
        {initials(p.player.name)}
        <Face player={p.player} />
      </i>
      <LinkTo kind="players" item={p.player} />
    </span>
  );
  const chip = (role: string) => (
    <span className={"role-tag tone-" + tone.get(role)}>
      <i aria-hidden="true" />
      {role}
    </span>
  );
  // The same figures for every kind of row.
  function figures<T>(
    of: (row: T) => Figures,
    title: (row: T) => string,
    names: { rate: string; best: string },
    withPlays: boolean,
  ): Column<T>[] {
    return [
      {
        label: "Wins",
        sort: (r) => (of(r).resolved ? of(r).wins : undefined),
        cell: (r) => wins(of(r), title(r)),
      },
      {
        label: names.rate,
        sort: (r) => of(r).rate,
        cell: (r) =>
          of(r).resolved ? <Meter rate={of(r).rate} /> : percent(undefined),
      },
      ...(withPlays
        ? ([
            {
              label: "Plays",
              sort: (r) => of(r).plays.length,
              cell: (r) => <Evidence title={title(r)} rows={of(r).plays} />,
            },
          ] as Column<T>[])
        : []),
      {
        label: "Avg score",
        sort: (r) => of(r).average,
        cell: (r) => num(of(r).average),
      },
      {
        label: names.best,
        sort: (r) => of(r).best,
        cell: (r) => {
          const { best, bestPlay } = of(r);
          return bestPlay ? (
            <button
              className="link"
              title="Open the play of this score"
              onClick={() => open({ kind: "play", play: bestPlay })}
            >
              {num(best)}
            </button>
          ) : (
            num(best)
          );
        },
      },
    ];
  }
  // A cooperative game: the party wins or loses together, and the game is
  // an opponent of its own. Each tab has the same columns and starts with
  // the row of the game, in every order.
  const { opponent } = results;
  if (opponent && results.players.length) {
    type Party = {
      key: string;
      name: string;
      label: React.ReactNode;
      title: string;
      f: Pick<Figures, "plays" | "wins" | "won" | "losses" | "lost" | "rate">;
      sub?: Party[];
    };
    const ofRole = (r: RoleRow, player?: PlayerRow): Party => ({
      key: (player ? player.player.id + "/" : "role/") + r.role,
      name: r.role,
      label: chip(r.role),
      title:
        game.name + (player ? " · " + player.player.name : "") + " · " + r.role,
      f: r,
    });
    const ofPlayer = (p: PlayerRow, roles: boolean): Party => ({
      key: "player/" + p.player.id,
      name: p.player.name,
      label: name(p),
      title: game.name + " · " + p.player.name,
      f: p,
      sub: roles ? p.roles.map((r) => ofRole(r, p)) : undefined,
    });
    const rows =
      shown === "Role"
        ? results.roles.map((r) => ofRole(r))
        : results.players.map((p) => ofPlayer(p, shown === "Player + Role"));
    const first = shown === "Player + Role" ? "Player › Role" : shown;
    const count = (l: Party, what: string, plays: Play[]) => (
      <Evidence title={l.title + " · " + what} rows={plays} />
    );
    return (
      <article className="results-card">
        {heading}
        <DataTable<Party>
          name={"Results by " + shown.toLowerCase()}
          className={shown === "Player + Role" ? "grouped" : undefined}
          columns={[
            { label: first, sort: (l) => l.name, cell: (l) => l.label },
            {
              label: "Win %",
              sort: (l) => l.f.rate,
              cell: (l) =>
                l.f.rate === undefined ? (
                  percent(undefined)
                ) : (
                  <Meter rate={l.f.rate} />
                ),
            },
            {
              label: "Plays",
              sort: (l) => l.f.plays.length,
              cell: (l) => count(l, "plays", l.f.plays),
            },
            {
              label: "Wins",
              sort: (l) => l.f.wins,
              cell: (l) => count(l, "wins", l.f.won),
            },
            {
              label: "Losses",
              sort: (l) => l.f.losses,
              cell: (l) => count(l, "losses", l.f.lost),
            },
          ]}
          pinned={[
            {
              key: "game",
              name: "The game",
              label: (
                <span className="who the-game">
                  <i aria-hidden="true">
                    <Dices size={15} />
                  </i>
                  The game
                </span>
              ),
              title: game.name + " · The game",
              f: opponent,
            },
          ]}
          rows={rows}
          sub={shown === "Player + Role" ? (l) => l.sub ?? [] : undefined}
          rowKey={(l) => l.key}
        />
        <p className="table-notes">
          The party wins or loses together, so each player has the result of the
          party. The game wins when the party loses. A play without a known
          result counts as a play only.
        </p>
      </article>
    );
  }
  const lineOf = (l: Line) => l.role ?? l.player;
  const lineTitle = (l: Line) =>
    game.name +
    " · " +
    l.player.player.name +
    (l.role ? " · " + l.role.role : "");
  return (
    <article className="results-card">
      {heading}
      {!results.players.length ? (
        <p>No identified players in these plays.</p>
      ) : shown === "Player" ? (
        <DataTable<PlayerRow>
          name="Results by player"
          columns={[
            { label: "Player", sort: (p) => p.player.name, cell: name },
            ...figures<PlayerRow>(
              (p) => p,
              (p) => game.name + " · " + p.player.name,
              { rate: "Win rate", best: "Best score" },
              false,
            ),
          ]}
          rows={results.players}
          rowKey={(p) => p.player.id}
        />
      ) : shown === "Role" ? (
        <DataTable<RoleRow>
          name="Results by role"
          columns={[
            { label: "Role", sort: (r) => r.role, cell: (r) => chip(r.role) },
            ...figures<RoleRow>(
              (r) => r,
              (r) => game.name + " · " + r.role,
              { rate: "Win %", best: "Best" },
              true,
            ),
          ]}
          rows={results.roles}
          rowKey={(r) => r.role}
        />
      ) : (
        <DataTable<Line>
          name="Results by player and role"
          className="grouped"
          columns={[
            {
              label: "Player › Role",
              sort: (l) => (l.role ? l.role.role : l.player.player.name),
              cell: (l) => (l.role ? chip(l.role.role) : name(l.player)),
            },
            ...figures<Line>(
              lineOf,
              lineTitle,
              { rate: "Win %", best: "Best" },
              true,
            ),
          ]}
          rows={results.players.map((player) => ({ player }))}
          sub={(l) =>
            l.player.roles.map((role) => ({ player: l.player, role }))
          }
          rowKey={(l) => l.player.player.id + "/" + (l.role?.role ?? "")}
        />
      )}
      <p className="table-notes">
        A shared win counts as a win. In a team play, each teammate receives the
        result of the team.{" "}
        {game.highestWins === false && !game.noPoints && "Low scores win."}
      </p>
    </article>
  );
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
  const hosts = byFrequency(data.asExpansion, (p) => [p.game]);
  // For a pure expansion, the statistics are the plays of its base game.
  const { host } = data;
  // Each location of the lifetime history, the most used first.
  const places = byFrequency(data.lifetime, (p) => (p.place ? [p.place] : []));
  const subject = host ?? game;
  // The statistics use these plays in the global filters, oldest first.
  // The score filters narrow them more.
  const own = useMemo(
    () =>
      chronological(
        data.period.filter((p) => p.game.id === subject.id),
        prefs.timeZone,
      ).map((r) => r.play),
    [data.period, subject.id, prefs.timeZone],
  );
  const scope = useScoreScope(own);
  // The plays in the score filters, newest first. The Recent plays card and
  // the Plays tab show the same plays.
  const recent = [...scope.scoped].reverse();
  const scored =
    !subject.noPoints &&
    scoring(scope.scoped, new Map()).scores.some((s) => !s.player.anonymous);
  // The newest plays. Next to the score summary they are the plays of the
  // statistics, so they obey the global filters and the score filters. With
  // the history cards, when no play is in the filters, they are lifetime.
  const recentCard = (items: Play[]) => (
    <article>
      <div className="heading">
        <h2>Recent plays</h2>
        {items.length > 5 && (
          <button className="link" onClick={() => update({ section: "Plays" })}>
            View all
          </button>
        )}
      </div>
      <HistoryList items={items.slice(0, 5)} />
    </article>
  );
  if (!data.lifetime.length)
    return (
      <div className="detail-stack game-page">
        <Hero game={game} data={data} bgg={bgg} />
        <EmptyState title="No plays recorded">
          Statistics show here after the first play of this game.
        </EmptyState>
        <Copies game={game} data={data} />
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
              ? "Statistics: " +
                data.period.length +
                " of " +
                plural(data.lifetime.length, "play") +
                " in the filters. Record and history: lifetime."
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
          {/* Statistics first: they obey the filters above them. */}
          <div className="detail-stack analytics game-stats">
            {host && (
              <p className="filter-note">
                Results and scores of the plays of{" "}
                <LinkTo kind="games" item={host} /> with this expansion.
                {hosts.length > 1 &&
                  " Plays of other games with this expansion do not count here."}
              </p>
            )}
            <ScoreFilters scope={scope} />
            {scope.scoped.length ? (
              <>
                {/* The summary first, with the newest plays next to it.
                    Then who wins, then the scores of one player in time. */}
                <div className="game-cols">
                  <ScoreSummary scope={scope} />
                  {recentCard(recent)}
                </div>
                <ResultsCard plays={scope.scoped} game={subject} />
                {scored && <ScoreHistory plays={scope.scoped} />}
              </>
            ) : (
              <EmptyState
                title={
                  own.length
                    ? "No plays match these filters"
                    : "No plays of this game in the filters"
                }
              >
                {own.length
                  ? "Change the number of players, the board, the variant or the expansion."
                  : "Results and scores show for plays in the global filters."}
              </EmptyState>
            )}
          </div>
          {/* The lifetime history, two cards on a row. The cards of a row
              have the height of the highest one, as on Home. */}
          <div className="game-cols">
            <Record game={game} data={data} />
            <Copies game={game} data={data} />
            {!!places.length && <Locations game={game} places={places} />}
            {!scope.scoped.length && recentCard(data.lifetime)}
            {!!hosts.length && (
              <Ranking title="Used with" kind="games" items={hosts} />
            )}
          </div>
        </>
      )}
      {section === "Plays" && (
        <div className="detail-stack">
          <ScoreFilters scope={scope} />
          {/* Without a score filter, the list also has the plays with this
              game as an expansion. */}
          {scope.filtered && !recent.length ? (
            <EmptyState title="No plays match these filters">
              Change the number of players, the board, the variant or the
              expansion.
            </EmptyState>
          ) : (
            <article>
              <HistoryList items={scope.filtered ? recent : data.period} />
            </article>
          )}
        </div>
      )}
    </div>
  );
}
