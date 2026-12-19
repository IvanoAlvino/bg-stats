import { useEffect, useMemo, useState } from "react";
import {
  averageMinutes,
  byPlayerCount,
  distribution,
  scoreSummary,
  scoring,
  type Score,
} from "@/domain/scores";
import { groupBy } from "@/domain/contests";
import { byFrequency, type Play, type SheetRow } from "@/domain/preview";
import { dateText, keyFor } from "@/domain/workspace";
import {
  LabeledSelect,
  Switch,
  duration,
  useExplorer,
} from "../explorer/shared";
import { EmptyState } from "../ui";
import Trend from "../trend";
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
  const { view, update, open, library, prefs } = useExplorer(),
    { num, date } = useFormat();
  const game = plays[0].game;
  const { data, loading, error, retry } = useSheets(game.id);
  const { scores, categories } = scoring(plays, data ?? new Map());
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
  const summary = scoreSummary(scores),
    time = averageMinutes(plays);
  const bars: { label: string; value?: number; from?: Score }[] = [
    { label: "Top score", from: summary.top },
    { label: "Highest losing", from: summary.highestLosing },
    { label: "Average winning", value: summary.averageWinning },
    { label: "Average score", value: summary.average },
    { label: "Lowest winning", from: summary.lowestWinning },
    { label: "Lowest score", from: summary.lowest },
  ];
  const longest = Math.max(summary.top?.value ?? 0, 0);
  const byCount = byPlayerCount(others, scoring(others, new Map()).scores);
  const points = byCount.some((r) => r.average !== undefined);
  // The chart starts again only when the scores change.
  const signature = history.map((h) => h.play.uuid + ":" + h.value).join();
  const line = useMemo(() => {
    const seen = new Map<string, number>();
    return {
      // Two plays on one day need different labels.
      labels: history.map((h) => {
        const day = dateText(h.play.date, prefs);
        const n = (seen.get(day) ?? 0) + 1;
        seen.set(day, n);
        return n > 1 ? day + " (" + n + ")" : day;
      }),
      points: history.map((h) => h.value),
      pick: (index: number) =>
        open({ kind: "play", play: history[index].play }),
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signature, prefs.dateFormat]);
  return (
    <>
      <article>
        <h2>Score summary</h2>
        {scores.length ? (
          <div className="score-bars">
            {bars.map(({ label, value, from }) => {
              const v = from?.value ?? value;
              return (
                <div key={label}>
                  <span>{label}</span>
                  <i>
                    {v !== undefined && (
                      <b
                        style={{
                          width:
                            (longest ? Math.max(v, 0) / longest : 0) * 100 +
                            "%",
                        }}
                      />
                    )}
                  </i>
                  <strong>
                    {from ? playLink(from.play, num(from.value)) : num(v)}
                  </strong>
                  <small>
                    {from && from.player.name + " · " + date(from.play)}
                  </small>
                </div>
              );
            })}
          </div>
        ) : (
          <p>No numeric scores in these plays.</p>
        )}
        <p className="score-time">
          Average time{" "}
          <strong>
            {time.mean === undefined ? "—" : duration(Math.round(time.mean))}
          </strong>{" "}
          · {time.timed} {time.timed === 1 ? "timed play" : "timed plays"}
        </p>
        {byCount.length > 1 && (
          <>
            <h3>By number of players</h3>
            <p>Select a number to filter the statistics.</p>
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
            · Oldest to newest. Select a point to open its play.
          </p>
          <div className="score-line">
            <Trend
              labels={line.labels}
              points={line.points}
              unit="Score"
              light={prefs.theme === "light"}
              pick={line.pick}
            />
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
    </>
  );
}
