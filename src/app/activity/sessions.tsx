import { useMemo } from "react";
import { sessions, timeline } from "@/domain/sessions";
import { normalizeSearch, timestamp } from "@/domain/workspace";
import { duration, Find, useExplorer, usePage } from "../explorer/shared";
import { Evidence } from "../analytics/shared";
import { Art } from "../art";
import { Trophy } from "lucide-react";
import { contest, mission } from "@/domain/contests";
import type { Play } from "@/domain/preview";

// The result of one play in plain words, or nothing when it is unknown.
function result(play: Play, me?: number) {
  const name = (p: { id: number; name: string }) =>
    p.id === me ? "You" : p.name;
  if (play.coop) {
    const won = mission(play);
    return won === true
      ? "Won together"
      : won === false
        ? "Lost together"
        : undefined;
  }
  const c = contest(play);
  const winners = c.sides.length
    ? c.sides
        .filter((s) => s.won)
        .flatMap((s) => s.members.map((m) => m.player))
    : play.winners;
  if (!winners.length) return;
  const names = winners.map(name).join(", ");
  if (play.teams) return "Winning team: " + names;
  return (winners.length > 1 ? "Shared win: " : "Winner: ") + names;
}

// Sessions are built automatically and only those with 2 or more plays show.
// Saved corrections from earlier versions are ignored.
export function Sessions() {
  const { prefs, view, update, all, plays, open, library } = useExplorer();
  const entries = useMemo(
    () => timeline(all, prefs.timeZone),
    [all, prefs.timeZone],
  );
  const data = useMemo(() => sessions(entries, []), [entries]);
  const selected = new Set(plays.map((p) => p.uuid));
  const items = data.sessions.filter((s) => {
    if (view.sessionPlay) return s.rows.some((r) => r.id === view.sessionPlay);
    if (s.rows.length < 2) return false;
    return s.plays.some(
      (p) =>
        selected.has(p.uuid) &&
        normalizeSearch(
          [p.game.name, p.place?.name, ...p.players.map((m) => m.name)].join(
            " ",
          ),
        ).includes(normalizeSearch(view.query)),
    );
  });
  const { rows, pager } = usePage(items, 8);
  return (
    <>
      <article>
        <div className="toolbar">
          {view.sessionPlay ? (
            <button
              className="link"
              onClick={() => update({ sessionPlay: undefined })}
            >
              All sessions
            </button>
          ) : (
            <Find placeholder="Game, player or location" />
          )}
          <strong>
            {items.length} {items.length === 1 ? "session" : "sessions"}
          </strong>
        </div>
        <details>
          <summary>How sessions work</summary>
          <p>
            Plays in a row at the same location, with at least one player in
            common, form a session when the break between them is 90 minutes or
            less.
          </p>
        </details>
      </article>
      {!items.length && (
        <article>No sessions with 2 or more plays for these filters.</article>
      )}
      {rows.map((s) => {
        const start = s.plays[0];
        const venues = [
          ...new Set(s.plays.map((p) => p.place?.name ?? "Location unknown")),
        ];
        const people = s.people.length;
        return (
          <article key={start.uuid} className="act-session">
            <div className="activity-line">
              <h2>{timestamp(start.originalDate ?? start.date, prefs)}</h2>
              <Evidence title="Full session" rows={s.plays} full>
                {s.plays.length} plays
              </Evidence>
            </div>
            <div className="session-facts">
              <span>{venues.join(" / ")}</span>
              <span>
                {people} different {people === 1 ? "player" : "players"}
              </span>
              <span>{duration(s.minutes)} played</span>
              <span>
                {s.elapsed === undefined
                  ? "Total time unknown"
                  : duration(s.elapsed) + " in total, with breaks"}
              </span>
            </div>
            <p>{s.people.map((p) => p.name).join(", ")}</p>
            {s.rows.map(({ play, id, flags }) => (
              <div className="session-entry" key={id}>
                <button onClick={() => open({ kind: "play", play })}>
                  <Art game={play.game} />
                  <span>
                    <strong>{play.game.name}</strong>
                    <small>
                      {timestamp(play.originalDate ?? play.date, prefs)} ·{" "}
                      {duration(play.minutes)}
                      {!selected.has(id) && " · Outside filters"}
                    </small>
                    {flags.length > 0 && <small>{flags.join(" · ")}</small>}
                  </span>
                </button>
                {result(play, library.me?.id) && (
                  <span className="session-result">
                    <Trophy size={14} aria-hidden />
                    {result(play, library.me?.id)}
                  </span>
                )}
              </div>
            ))}
          </article>
        );
      })}
      {pager}
    </>
  );
}
