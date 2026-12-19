import { useMemo } from "react";
import { ArrowDown, ArrowUp } from "lucide-react";
import { replay } from "@/domain/ratings";
import type { Play } from "@/domain/preview";
import { dateText } from "@/domain/workspace";
import { useExplorer, Switch } from "../explorer/shared";
import { Evidence, Exclusions, Table, useFormat } from "./shared";

/** A rating change: green with an up arrow for a gain, red with a down arrow for a loss. */
function RatingChange({
  value,
  text,
}: {
  value: number;
  text: (n: number) => string;
}) {
  const shown = text(Math.abs(value));
  // A change that rounds to zero shows as no change.
  if (Math.round(Math.abs(value) * 100) === 0)
    return <td className="rating-change">No change</td>;
  const up = value > 0;
  const Arrow = up ? ArrowUp : ArrowDown;
  return (
    <td className={"rating-change " + (up ? "up" : "down")}>
      <span className="rating-change-value">
        <Arrow size={12} strokeWidth={2.75} aria-hidden />
        {(up ? "+" : "−") + shown}
      </span>
    </td>
  );
}

export function Changes({ play }: { play: Play }) {
  const { all, prefs } = useExplorer(),
    { num } = useFormat();
  const { board, excluded } = useMemo(
    () => replay(all, play.game.id, prefs.timeZone),
    [all, play.game.id, prefs.timeZone],
  );
  const changes = board.flatMap((b) =>
    b.changes.filter((c) => c.play.uuid === play.uuid),
  );
  if (!changes.length)
    return (
      <p>
        Unrated ·{" "}
        {[...excluded].find(([, rows]) =>
          rows.some((p) => p.uuid === play.uuid),
        )?.[0] ?? "No ranked outcome"}
      </p>
    );
  return (
    <>
      <p>Per-game TrueSkill rating</p>
      <Table
        name="Rating changes"
        labels={["Player", "Before", "After", "Change"]}
      >
        {changes.map(({ player, before, after }) => (
          <tr key={player.id}>
            <th>{player.name}</th>
            <td>{num(before.mu)}</td>
            <td>{num(after.mu)}</td>
            <RatingChange value={after.mu - before.mu} text={num} />
          </tr>
        ))}
      </Table>
    </>
  );
}

export default function Rankings({ gameId }: { gameId?: number }) {
  const { all, prefs, bounds, view, update, open } = useExplorer(),
    { num, date } = useFormat();
  const min = view.minimum ?? 5;
  const { board, excluded, rated, uncertain } = useMemo(
    () =>
      replay(
        all.filter(
          (p) =>
            (view.overall || gameId !== undefined) &&
            (!bounds.end || p.date <= bounds.end),
        ),
        view.overall ? undefined : gameId,
        prefs.timeZone,
      ),
    [all, bounds.end, view.overall, gameId, prefs.timeZone],
  );
  const sorted = [
    ...board.filter((b) => b.changes.length >= min),
    ...board.filter((b) => b.changes.length < min),
  ];
  const selected =
    sorted.find((b) => b.player.id === view.ratingPlayer) ?? sorted[0];
  return (
    <>
      <article>
        <div className="a-controls">
          <Switch
            name="Rating scope"
            options={["Per game", "Overall · experimental"]}
            selected={view.overall ? "Overall · experimental" : "Per game"}
            set={(s) =>
              update({ overall: s !== "Per game", ratingPlayer: undefined })
            }
          />
          <label>
            Minimum plays{" "}
            <input
              type="number"
              min={1}
              max={99999}
              defaultValue={min}
              onBlur={(e) => {
                e.target.value = String(min);
              }}
              onChange={(e) =>
                e.target.value &&
                update({
                  minimum: Math.min(
                    99999,
                    Math.max(1, Math.floor(Number(e.target.value))),
                  ),
                })
              }
            />
          </label>
        </div>
        <h2>TrueSkill leaderboard</h2>
        <p>
          Full {view.overall ? "cross-game" : "game"} history{" "}
          {bounds.end
            ? "through " + dateText(bounds.end, prefs)
            : "through the latest play"}
          . Only the end date limits replay.{" "}
          {view.overall &&
            "This separate model combines games that can reward different skills."}
        </p>
        <p>
          <Evidence full rows={rated} title="Rated contests" /> rated plays ·
          Score = mean − 3 × uncertainty. Select a player to see their rating
          history.
        </p>
        {uncertain && (
          <p>
            Some start times are imprecise or identical. Play IDs break ties.
          </p>
        )}
        {sorted.length > 0 ? (
          <Table
            name="Leaderboard"
            labels={[
              "Player",
              "Score",
              "Mean",
              "Uncertainty",
              "Rated plays",
              "Last rated",
            ]}
          >
            {sorted.map(({ player, play, changes, after, score }, i) => (
              <tr key={player.id}>
                <th>
                  <button
                    className="link"
                    aria-pressed={selected === sorted[i]}
                    onClick={() => update({ ratingPlayer: player.id })}
                  >
                    {changes.length >= min ? i + 1 + ". " : ""}
                    {player.name}
                  </button>
                  {changes.length < min && <small>Provisional</small>}
                </th>
                <td>
                  <strong>{num(score)}</strong>
                </td>
                <td>{num(after.mu)}</td>
                <td>± {num(after.sigma)}</td>
                <td>
                  <Evidence
                    full
                    title={player.name + " · Rated plays"}
                    rows={changes.map((c) => c.play)}
                  />
                </td>
                <td>
                  <button
                    className="link"
                    onClick={() => open({ kind: "play", play })}
                  >
                    {date(play)}
                  </button>
                </td>
              </tr>
            ))}
          </Table>
        ) : (
          <p>No ranked contests for this selection.</p>
        )}
        <Exclusions groups={excluded} full />
        <small>
          Model v1 · start 25 ± 8.33 · performance spread 4.17 · drift 0.083 ·
          draw probability 10%
        </small>
      </article>
      {selected && (
        <article>
          <h2>{selected.player.name} · rating history</h2>
          <Table
            name="Rating history"
            labels={[
              "Play",
              "Game",
              "Mean before",
              "Mean after",
              "Uncertainty before",
              "After",
            ]}
          >
            {[...selected.changes].reverse().map(({ play, before, after }) => (
              <tr key={play.uuid}>
                <th>
                  <button
                    className="link"
                    onClick={() => open({ kind: "play", play })}
                  >
                    {date(play)}
                  </button>
                </th>
                <td>{play.game.name}</td>
                <td>{num(before.mu)}</td>
                <td>{num(after.mu)}</td>
                <td>{num(before.sigma)}</td>
                <td>{num(after.sigma)}</td>
              </tr>
            ))}
          </Table>
        </article>
      )}
    </>
  );
}
