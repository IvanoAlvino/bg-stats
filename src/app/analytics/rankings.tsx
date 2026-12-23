import { useMemo } from "react";
import { PlayerName } from "../avatar";
import { conservative, replay } from "@/domain/ratings";
import Trend from "../trend";
import type { Play } from "@/domain/preview";
import { dateText } from "@/domain/workspace";
import { useExplorer, Switch } from "../explorer/shared";
import { DataTable } from "../ui/table";
import { Evidence, Exclusions, useFormat } from "./shared";

/** A rating change: green with ▲ for a gain, red with ▼ for a loss. */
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
    return <span className="rating-change">No change</span>;
  const up = value > 0;
  return (
    <span className={"rating-change " + (up ? "up" : "down")}>
      <span className="arrow" aria-hidden>
        {up ? "▲" : "▼"}
      </span>
      {up ? "+" : "−"}
      {shown}
    </span>
  );
}

// The rating after each rated play, oldest first. The rating is the
// conservative score of the leaderboard: mean minus three uncertainties.
function RatingLine({
  changes,
}: {
  changes: { play: Play; after: { mu: number; sigma: number } }[];
}) {
  const { prefs, open } = useExplorer();
  const seen = new Map<string, number>();
  // Two plays on one day need different labels.
  const labels = changes.map((c) => {
    const day = dateText(c.play.date, prefs);
    const n = (seen.get(day) ?? 0) + 1;
    seen.set(day, n);
    return n > 1 ? day + " (" + n + ")" : day;
  });
  if (changes.length < 2) return null;
  return (
    <>
      <p>
        Rating after each play, oldest to newest. Select a point to open its
        play.
      </p>
      <div className="score-line">
        <Trend
          labels={labels}
          points={changes.map(
            (c) => Math.round(conservative(c.after) * 10) / 10,
          )}
          unit="Rating"
          theme={prefs.theme}
          pick={(i) => open({ kind: "play", play: changes[i].play })}
        />
      </div>
    </>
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
      <DataTable
        name="Rating changes"
        rows={changes}
        rowKey={(c) => c.player.id}
        columns={[
          {
            label: "Player",
            sort: (c) => c.player.name,
            cell: (c) => <PlayerName player={c.player} />,
          },
          {
            label: "Before",
            sort: (c) => c.before.mu,
            cell: (c) => num(c.before.mu),
          },
          {
            label: "After",
            sort: (c) => c.after.mu,
            cell: (c) => num(c.after.mu),
          },
          {
            label: "Change",
            sort: (c) => c.after.mu - c.before.mu,
            cell: (c) => (
              <RatingChange value={c.after.mu - c.before.mu} text={num} />
            ),
          },
        ]}
      />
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
          <DataTable
            name="Leaderboard"
            rows={sorted.map((row, i) => ({ ...row, place: i + 1 }))}
            rowKey={(r) => r.player.id}
            columns={[
              {
                label: "Player",
                sort: (r) => r.player.name,
                cell: ({ player, changes, place }) => (
                  <>
                    <button
                      className="link"
                      aria-pressed={selected?.player.id === player.id}
                      onClick={() => update({ ratingPlayer: player.id })}
                    >
                      <PlayerName player={player}>
                        {changes.length >= min ? place + ". " : ""}
                        {player.name}
                      </PlayerName>
                    </button>
                    {changes.length < min && <small>Provisional</small>}
                  </>
                ),
              },
              {
                label: "Score",
                sort: (r) => r.score,
                cell: (r) => <strong>{num(r.score)}</strong>,
              },
              {
                label: "Mean",
                sort: (r) => r.after.mu,
                cell: (r) => num(r.after.mu),
              },
              {
                label: "Uncertainty",
                sort: (r) => r.after.sigma,
                cell: (r) => "± " + num(r.after.sigma),
              },
              {
                label: "Rated plays",
                sort: (r) => r.changes.length,
                cell: ({ player, changes }) => (
                  <Evidence
                    full
                    title={player.name + " · Rated plays"}
                    rows={changes.map((c) => c.play)}
                  />
                ),
              },
              {
                label: "Last rated",
                sort: (r) => r.play.date,
                cell: ({ play }) => (
                  <button
                    className="link"
                    onClick={() => open({ kind: "play", play })}
                  >
                    {date(play)}
                  </button>
                ),
              },
            ]}
          />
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
          <RatingLine changes={selected.changes} />
          <DataTable
            name="Rating history"
            rows={[...selected.changes].reverse()}
            rowKey={(c) => c.play.uuid ?? c.play.date}
            columns={[
              {
                label: "Play",
                sort: (c) => c.play.date,
                cell: ({ play }) => (
                  <button
                    className="link"
                    onClick={() => open({ kind: "play", play })}
                  >
                    {date(play)}
                  </button>
                ),
              },
              {
                label: "Game",
                sort: (c) => c.play.game.name,
                cell: (c) => c.play.game.name,
              },
              {
                label: "Mean before",
                sort: (c) => c.before.mu,
                cell: (c) => num(c.before.mu),
              },
              {
                label: "Mean after",
                sort: (c) => c.after.mu,
                cell: (c) => num(c.after.mu),
              },
              {
                label: "Uncertainty before",
                sort: (c) => c.before.sigma,
                cell: (c) => num(c.before.sigma),
              },
              {
                label: "After",
                sort: (c) => c.after.sigma,
                cell: (c) => num(c.after.sigma),
              },
            ]}
          />
        </article>
      )}
    </>
  );
}
