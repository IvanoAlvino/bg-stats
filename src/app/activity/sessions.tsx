import { useMemo } from "react";
import { sessions, timeline } from "@/domain/sessions";
import { keyFor, normalizeSearch, timestamp } from "@/domain/workspace";
import {
  duration,
  Find,
  LinkTo,
  useExplorer,
  usePage,
} from "../explorer/shared";
import { Evidence } from "../analytics/shared";
import { Art } from "../art";
import { Trophy } from "lucide-react";
import { playResult as result } from "@/domain/activity";
import type { Play } from "@/domain/preview";

// Sessions are built automatically and only those with 2 or more plays show.
// Saved corrections from earlier versions are ignored.
export function Sessions() {
  const { prefs, view, update, all, plays, open } = useExplorer();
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
            <p className="session-people">
              {s.people.map((p) => (
                <LinkTo key={keyFor(p)} kind="players" item={p} />
              ))}
            </p>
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
                {result(play) && (
                  <span className="session-result">
                    <Trophy size={14} aria-hidden />
                    {result(play)}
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
