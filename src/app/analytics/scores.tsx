import { useEffect, useState } from "react";
import { distribution, scoreGroups, scoring } from "@/domain/scores";
import { groupBy, cooperative } from "@/domain/contests";
import type { Play, SheetRow } from "@/domain/preview";
import { useExplorer } from "../explorer/shared";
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

export default function Scores({ plays }: { plays: Play[] }) {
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
  return (
    <>
      <article>
        <div className="a-controls">
          <h2>Final scores</h2>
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
        </div>
        <p>
          {scores.length} of {total} human results have numeric scores across{" "}
          <Evidence title="Scoring format" rows={rows} /> plays. Formats
          separate game modes, boards, variants and sheet versions.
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
