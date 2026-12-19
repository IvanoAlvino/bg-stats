import { useEffect, useState } from "react";
import {
  averageMinutes,
  byPlayerCount,
  distribution,
  scoreGroups,
  scoreSummary,
  scoring,
  type Score,
} from "@/domain/scores";
import { groupBy, cooperative } from "@/domain/contests";
import { byFrequency, type Play, type SheetRow } from "@/domain/preview";
import { keyFor } from "@/domain/workspace";
import {
  LabeledSelect,
  Switch,
  duration,
  useExplorer,
} from "../explorer/shared";
import { EmptyState, StatRow, type Stat } from "../ui";
import { Evidence, Person, Table, useFormat } from "./shared";

const mean = (rows: { value: number }[]) =>
  distribution(rows.map((r) => r.value))?.mean;
function useSheets(game: number) {
  const { revision } = useExplorer();
  const [data, setData] = useState<Map<string, SheetRow[]>>();
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!revision) return;
    const controller = new AbortController();
    setError("");
    fetch("/api/analytics/sheets?game=" + game + "&revision=" + revision, {
      signal: controller.signal,
      cache: "no-store",
    })
      .then(async (response) => {
        if (response.status === 409) {
          setError("Library changed. Reload to see the latest scores.");
          return;
        }
        if (!response.ok) throw Error();
        const items: { uuid: string; rows: SheetRow[] }[] =
          await response.json();
        setData(new Map(items.map((item) => [item.uuid, item.rows])));
      })
      .catch(() => {
        if (!controller.signal.aborted)
          setError("Couldn’t load the score sheets.");
      });
    return () => controller.abort();
  }, [game, revision, attempt]);
  return {
    data,
    error,
    loading: revision && !data,
    retry: () => setAttempt((n) => n + 1),
  };
}

function description(play: Play) {
  return [
    play.coop
      ? "Co-op"
      : play.teams
        ? "Teams"
        : play.players.length === 1
          ? "Solo"
          : "Individual",
    play.variant,
    play.board,
    play.scoring && "Mode " + play.scoring,
    play.template
      ? "Score sheet" + (play.sheetVersion ? " v" + play.sheetVersion : "")
      : undefined,
    play.scoreType && "Type " + play.scoreType,
  ]
    .filter(Boolean)
    .join(" · ");
}

const distinct = (values: (string | undefined)[]) =>
  [...new Set(values.flatMap((v) => (v ? [v] : [])))].sort((a, b) =>
    a.localeCompare(b, "en", { numeric: true }),
  );
const all = { value: "", label: "All" };

// The filters narrow the plays. The statistics are in Summary, which needs
// one play or more.
export default function Scores({ plays }: { plays: Play[] }) {
  const { view, update } = useExplorer();
  const counts = [...new Set(plays.map((p) => p.players.length))].sort(
    (a, b) => a - b,
  );
  const boards = distinct(plays.map((p) => p.board)),
    variants = distinct(plays.map((p) => p.variant)),
    expansions = byFrequency(plays, (p) => p.expansions ?? []);
  // A choice from another game does not apply to this game.
  const count = counts.find((n) => n === view.scorePlayers),
    board = boards.find((b) => b === view.scoreBoard),
    variant = variants.find((v) => v === view.scoreVariant),
    expansion = expansions.find(
      (e) => keyFor(e.item) === view.scoreExpansion,
    )?.item;
  const others = plays.filter(
    (p) =>
      (!board || p.board === board) &&
      (!variant || p.variant === variant) &&
      (!expansion || p.expansions?.some((g) => g.id === expansion.id)),
  );
  const scoped = others.filter(
    (p) => count === undefined || p.players.length === count,
  );
  const filtered = scoped.length !== plays.length;
  const clear = {
    scorePlayers: undefined,
    scoreBoard: undefined,
    scoreVariant: undefined,
    scoreExpansion: undefined,
  };
  const bar =
    counts.length > 1 ||
    boards.length > 1 ||
    variants.length > 1 ||
    expansions.length > 0;
  return (
    <>
      {bar && (
        <article className="score-filters">
          <div className="toolbar">
            {counts.length > 1 && <span className="filter-label">Players</span>}
            {counts.length > 1 && (
              <Switch
                name="Number of players"
                options={["All", ...counts.map(String)]}
                selected={count === undefined ? "All" : String(count)}
                set={(v) =>
                  update({ scorePlayers: v === "All" ? undefined : Number(v) })
                }
              />
            )}
            {boards.length > 1 && (
              <LabeledSelect
                label="Board"
                value={board ?? ""}
                set={(v) => update({ scoreBoard: v || undefined })}
                choices={[all, ...boards.map((b) => ({ value: b, label: b }))]}
              />
            )}
            {variants.length > 1 && (
              <LabeledSelect
                label="Variant"
                value={variant ?? ""}
                set={(v) => update({ scoreVariant: v || undefined })}
                choices={[
                  all,
                  ...variants.map((v) => ({ value: v, label: v })),
                ]}
              />
            )}
            {expansions.length > 0 && (
              <LabeledSelect
                label="Expansion"
                value={expansion ? keyFor(expansion) : ""}
                set={(v) => update({ scoreExpansion: v || undefined })}
                choices={[
                  all,
                  ...expansions.map(({ item, count }) => ({
                    value: keyFor(item),
                    label: item.name + " (" + count + ")",
                  })),
                ]}
              />
            )}
            <p className="ml-auto">
              {filtered
                ? scoped.length + " of " + plays.length + " plays"
                : plays.length + (plays.length === 1 ? " play" : " plays")}
              {filtered && (
                <>
                  {" · "}
                  <button className="link" onClick={() => update(clear)}>
                    Clear
                  </button>
                </>
              )}
            </p>
          </div>
        </article>
      )}
      {scoped.length ? (
        <Summary plays={scoped} others={others} count={count} />
      ) : (
        <EmptyState title="No plays match these filters">
          Change the number of players, the board, the variant or the expansion.
        </EmptyState>
      )}
    </>
  );
}

function Summary({
  plays,
  others,
  count,
}: {
  plays: Play[];
  /** The plays in all filters except the number of players. */
  others: Play[];
  count?: number;
}) {
  const { view, update, open, library } = useExplorer(),
    { num, date } = useFormat();
  const game = plays[0].game;
  const { data, loading, error, retry } = useSheets(game.id);
  const groups = scoreGroups(plays),
    key =
      view.scoreGroup && groups.has(view.scoreGroup)
        ? view.scoreGroup
        : [...groups.keys()][0];
  const rows = groups.get(key)!;
  const { scores, total, margins, categories } = scoring(
    rows,
    data ?? new Map(),
  );
  const solo =
    rows[0].players.length === 1 && !rows[0].coop
      ? cooperative(rows)
      : undefined;
  const dist = distribution(scores.map((s) => s.value));
  const records = [
    ...groupBy(
      scores.filter((s) => !s.player.anonymous),
      (s) => s.player.id,
    ).values(),
  ];
  const people = records.map((list) => list[0].player);
  const person =
    people.find((p) => p.id === (view.focusPlayer ?? library.me?.id)) ??
    people[0];
  const history = records.find((r) => r[0].player.id === person?.id) ?? [];
  const playLink = (p: Play, text: string) => (
    <button className="link" onClick={() => open({ kind: "play", play: p })}>
      {text}
    </button>
  );
  const maxMargin = margins.reduce(
    (best, row) => (row.value > best.value ? row : best),
    margins[0],
  );
  const summary = scoreSummary(scores),
    time = averageMinutes(rows);
  const extreme = (label: string, s?: Score): Stat => ({
    label,
    value: s ? playLink(s.play, num(s.value)) : "—",
    note: s ? s.player.name + " · " + date(s.play) : undefined,
  });
  const byCount = byPlayerCount(others, scoring(others, new Map()).scores);
  const points = byCount.some((r) => r.average !== undefined);
  return (
    <>
      <article>
        <div className="a-controls">
          <h2>Score summary</h2>
          {groups.size > 1 && (
            <select
              aria-label="Scoring format"
              value={key}
              onChange={(e) => update({ scoreGroup: e.target.value })}
            >
              {[...groups].map(([id, list], i) => (
                <option key={id} value={id}>
                  {i + 1}. {description(list[0])} ({list.length})
                </option>
              ))}
            </select>
          )}
        </div>
        <p>
          {description(rows[0])} ·{" "}
          <Evidence title="Scoring format" rows={rows} />{" "}
          {rows.length === 1 ? "play" : "plays"} · {scores.length} scores.
          {groups.size > 1 &&
            " Formats separate game modes, boards, variants and sheet versions."}
        </p>
        <StatRow
          stats={[
            ...(scores.length
              ? [
                  extreme("Top score", summary.top),
                  extreme("Highest losing", summary.highestLosing),
                  {
                    label: "Average winning",
                    value: num(summary.averageWinning),
                  },
                  { label: "Average score", value: num(summary.average) },
                  extreme("Lowest winning", summary.lowestWinning),
                  extreme("Lowest score", summary.lowest),
                ]
              : []),
            {
              label: "Average time",
              value:
                time.mean === undefined ? "—" : duration(Math.round(time.mean)),
              note:
                time.timed +
                (time.timed === 1 ? " timed play" : " timed plays"),
            },
          ]}
        />
        {byCount.length > 1 && (
          <>
            <h3>By number of players</h3>
            <p>
              All scoring formats in the filters. Select a number to filter the
              statistics.
            </p>
            <Table
              name="By number of players"
              labels={[
                "Players",
                "Plays",
                "Average time",
                ...(points ? ["Average score", "Average winning"] : []),
              ]}
            >
              {byCount.map((r) => (
                <tr
                  key={r.players}
                  className={r.players === count ? "picked" : undefined}
                >
                  <th>
                    <button
                      className="link"
                      aria-pressed={r.players === count}
                      onClick={() =>
                        update({
                          scorePlayers:
                            r.players === count ? undefined : r.players,
                        })
                      }
                    >
                      {r.players}
                    </button>
                  </th>
                  <td>
                    <Evidence
                      title={game.name + " · " + r.players + " players"}
                      rows={r.plays}
                    />
                  </td>
                  <td>
                    {r.time.mean === undefined
                      ? "—"
                      : duration(Math.round(r.time.mean))}
                  </td>
                  {points && (
                    <>
                      <td>{num(r.average)}</td>
                      <td>{num(r.averageWinning)}</td>
                    </>
                  )}
                </tr>
              ))}
            </Table>
          </>
        )}
      </article>
      <article>
        <h2>Final scores</h2>
        <p>
          {scores.length} of {total} human results have numeric scores across{" "}
          <Evidence title="Scoring format" rows={rows} /> plays.
        </p>
        {solo && (
          <p>
            Solo · {solo.wins} wins · {solo.losses} losses against an NPC ·{" "}
            {solo.unknown} unknown outcomes
          </p>
        )}
        {dist && (
          <Table
            name="Score distribution"
            labels={["Mean", "Low", "Q1", "Median", "Q3", "High", "Sample SD"]}
          >
            <tr>
              {[
                dist.mean,
                dist.min,
                dist.q1,
                dist.median,
                dist.q3,
                dist.max,
                dist.sd,
              ].map((v, i) => (
                <td key={i}>{num(v)}</td>
              ))}
            </tr>
          </Table>
        )}
        {maxMargin ? (
          <p>
            Average winning margin <strong>{num(mean(margins))}</strong> over{" "}
            <Evidence
              title="Comparable margins"
              rows={margins.map((m) => m.play)}
            />{" "}
            plays · Largest{" "}
            {playLink(
              maxMargin.play,
              num(maxMargin.value) + " on " + date(maxMargin.play),
            )}
          </p>
        ) : (
          <p>No verified numerical margins.</p>
        )}
      </article>
      {person && (
        <article>
          <div className="a-controls">
            <h2>Score history</h2>
            <Person
              label="Score history player"
              value={person.id}
              people={people}
              set={(focusPlayer) => update({ focusPlayer })}
            />
          </div>
          <p>
            {person.name} · {history.length} scores · Mean {num(mean(history))}{" "}
            · Oldest to newest
          </p>
          <div className="a-history">
            {history.map(({ value, play }) => {
              const height =
                dist!.max === dist!.min
                  ? 50
                  : 10 + (90 * (value - dist!.min)) / (dist!.max - dist!.min);
              return (
                <button
                  key={play.uuid}
                  title={date(play)}
                  onClick={() => open({ kind: "play", play })}
                >
                  <b>{num(value)}</b>
                  <span>
                    <i style={{ height: height + "%" }} />
                  </span>
                  <small>{date(play)}</small>
                </button>
              );
            })}
          </div>
        </article>
      )}
      <article>
        <h2>Scoring categories</h2>
        {error ? (
          <p role="alert">
            {error}{" "}
            <button className="link" onClick={retry}>
              Retry
            </button>
          </p>
        ) : loading ? (
          <p role="status">Loading score sheets…</p>
        ) : categories.size ? (
          <>
            <p>
              Only matched numeric cells count. Category values stay separate
              from final scores.
            </p>
            <Table
              name="Scoring categories"
              labels={[
                "Category",
                "Scores",
                "Mean",
                "Winners",
                "Winner mean",
                "Winner range",
                person?.name ?? "Player",
                "Plays",
              ]}
            >
              {[...categories].map(([id, items]) => {
                const winners = items.filter((c) => c.won),
                  d = distribution(winners.map((c) => c.value));
                return (
                  <tr key={id}>
                    <th>{items[0].label}</th>
                    <td>{items.length}</td>
                    <td>{num(mean(items))}</td>
                    <td>{winners.length}</td>
                    <td>{num(d?.mean)}</td>
                    <td>{d ? num(d.min) + " to " + num(d.max) : "—"}</td>
                    <td>
                      {num(
                        mean(items.filter((c) => c.player.id === person?.id)),
                      )}
                    </td>
                    <td>
                      <Evidence
                        rows={items.map((c) => c.play)}
                        title={items[0].label}
                      />
                    </td>
                  </tr>
                );
              })}
            </Table>
          </>
        ) : (
          <p>No matched numeric categories in these plays.</p>
        )}
      </article>
      {!!records.length && (
        <article>
          <h2>Player records</h2>
          <p>
            Select a score to open its play.{" "}
            {game.highestWins === undefined || game.noPoints
              ? "Scoring direction unavailable."
              : game.highestWins
                ? "High scores win."
                : "Low scores win."}
          </p>
          <Table
            name="Records"
            labels={["Player", "Low", "High", "Mean", "Scores"]}
          >
            {records.map((list) => {
              const sorted = [...list].sort((a, b) => a.value - b.value);
              return (
                <tr key={list[0].player.id}>
                  <th>{list[0].player.name}</th>
                  {[sorted[0], sorted.at(-1)!].map((s, i) => (
                    <td key={i}>
                      {playLink(s.play, num(s.value))}
                      <small>{date(s.play)}</small>
                    </td>
                  ))}
                  <td>{num(mean(list))}</td>
                  <td>{list.length}</td>
                </tr>
              );
            })}
          </Table>
        </article>
      )}
    </>
  );
}
