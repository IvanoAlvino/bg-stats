import { useEffect, useMemo, useState } from "react";
import {
  sessions,
  timeline,
  type Correction,
  type Decision,
} from "@/domain/sessions";
import { normalizeSearch, timestamp } from "@/domain/workspace";
import {
  duration,
  Find,
  useExplorer,
  usePage,
  Select,
} from "../explorer/shared";
import { Evidence } from "../analytics/shared";
import { Art } from "../art";
import { Outcomes } from "./trends";

function useCorrections() {
  const { revision, localCorrections, setLocalCorrections } = useExplorer();
  const [saved, setSaved] = useState<Correction[]>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [refresh, reload] = useState(0);
  const records = revision ? saved : localCorrections;
  useEffect(() => {
    if (!revision) return;
    const controller = new AbortController();
    setError("");
    setSaved(undefined);
    fetch("/api/sessions?revision=" + revision, {
      signal: controller.signal,
      cache: "no-store",
    })
      .then(async (r) => {
        if (!r.ok) throw Error();
        const data = await r.json();
        if (!controller.signal.aborted) setSaved(data);
      })
      .catch(() => {
        if (!controller.signal.aborted)
          setError(
            "Cannot load session corrections. Reload the library and try again.",
          );
      });
    return () => controller.abort();
  }, [revision, refresh]);
  async function edit(playUuid: string, after: Decision | null) {
    if (!records || busy) return;
    const current = records.find((c) => c.playUuid === playUuid);
    if (!revision) {
      const list = records.filter((r) => r.playUuid !== playUuid);
      if (after) list.push({ playUuid, ...after });
      setLocalCorrections(list);
      return;
    }
    const before = current
      ? { action: current.action, previousUuid: current.previousUuid }
      : null;
    setBusy(true);
    setError("");
    try {
      const r = await fetch("/api/sessions", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ revision, playUuid, before, after }),
      });
      if (r.status === 409) {
        setError("The library or correction changed. Reload before editing.");
        return;
      }
      if (!r.ok) throw Error();
      setSaved(await r.json());
    } catch {
      setError(
        "Could not save this correction. Check the connection and retry.",
      );
    } finally {
      setBusy(false);
    }
  }
  return { records, busy, error, edit, reload: () => reload((v) => v + 1) };
}

export function Sessions() {
  const { prefs, view, update, all, plays, open, revision } = useExplorer();
  const { records, busy, error, edit, reload } = useCorrections();
  const entries = useMemo(
    () => timeline(all, prefs.timeZone),
    [all, prefs.timeZone],
  );
  const data = useMemo(
    () => sessions(entries, records ?? []),
    [entries, records],
  );
  const selected = new Set(plays.map((p) => p.uuid));
  const scope = view.sessionScope ?? "All sessions";
  const items = data.sessions.filter((s) => {
    if (view.sessionPlay) return s.rows.some((r) => r.id === view.sessionPlay);
    if (scope === "Multiple plays" && s.rows.length < 2) return false;
    if (scope === "Corrected" && !s.rows.some((r) => r.manual)) return false;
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
  const reset = (id: string) => (
    <button className="link" disabled={busy} onClick={() => edit(id, null)}>
      Reset correction
    </button>
  );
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
            <>
              <Find placeholder="Game, player or location" />
              <Select
                name="Session type"
                choices={["All sessions", "Multiple plays", "Corrected"]}
                value={scope}
                set={(sessionScope) => update({ sessionScope })}
              />
            </>
          )}
          <strong>
            {items.length} {items.length === 1 ? "session" : "sessions"}
          </strong>
        </div>
        <small>
          Full sessions containing matching plays · {prefs.timeZone} ·{" "}
          {revision
            ? "Corrections saved on this server"
            : "Corrections last until this preview or tab closes"}
        </small>
        <details>
          <summary>How sessions work</summary>
          <p>
            Consecutive plays at the same known location with a shared
            identified player form a session when the gap is 90 minutes or less.
            Missing duration uses the previous start. Unknown or ambiguous
            starts stay separate. Tied starts use play ID order.
          </p>
          <p>
            Split starts a session here. Join combines this play with the
            previous active play, even across a longer break. Exclude removes it
            from sessions only. All changes can be reset. Session totals include
            plays outside the filters.
          </p>
        </details>
        {error && (
          <p role="alert">
            {error}{" "}
            <button className="link" onClick={reload}>
              Retry
            </button>
          </p>
        )}
        {!records && !error && <p role="status">Loading corrections…</p>}
        {records && !!data.orphaned.length && (
          <details open>
            <summary>
              Corrections needing review · {data.orphaned.length}
            </summary>
            <p>
              A play is missing or its previous neighbor changed. These
              corrections are inactive.
            </p>
            {data.orphaned.map((c) => (
              <div key={c.playUuid} className="activity-line">
                <small>
                  {c.action} · {c.playUuid}{" "}
                  {c.previousUuid && "with " + c.previousUuid}
                </small>
                {reset(c.playUuid)}
              </div>
            ))}
          </details>
        )}
        {records && !!data.excluded.length && (
          <details
            open={
              data.excluded.some((p) => p.uuid === view.sessionPlay) ||
              undefined
            }
          >
            <summary>Excluded plays · {data.excluded.length}</summary>
            {data.excluded.map((p) => (
              <div key={p.uuid} className="activity-line">
                <small>
                  {p.game.name} · {timestamp(p.originalDate ?? p.date, prefs)}
                </small>
                {reset(p.uuid!)}
              </div>
            ))}
          </details>
        )}
      </article>
      {records && !items.length && (
        <article>
          No matching sessions. Check the filters and excluded plays.
        </article>
      )}
      {records &&
        rows.map((s) => {
          const start = s.plays[0];
          const venues = [
            ...new Set(s.plays.map((p) => p.place?.name ?? "Location unknown")),
          ];
          return (
            <article key={start.uuid} className="act-session">
              <div className="activity-line">
                <h2>{timestamp(start.originalDate ?? start.date, prefs)}</h2>
                <Evidence title="Full session" rows={s.plays} full>
                  {s.plays.length} {s.plays.length === 1 ? "play" : "plays"}
                </Evidence>
              </div>
              <div className="activity-facts">
                <span>{venues.join(" / ")}</span>
                <span>{s.people.length} identified</span>
                <span>{duration(s.minutes)} played</span>
                <span>
                  {s.elapsed === undefined
                    ? "Elapsed time unknown"
                    : duration(s.elapsed) + " elapsed"}
                </span>
              </div>
              <p>{s.people.map((p) => p.name).join(", ")}</p>
              <Outcomes rows={s.plays} />
              {s.rows.map(({ play, id, manual, flags, previous }, index) => (
                <div className="session-entry" key={id}>
                  <button onClick={() => open({ kind: "play", play })}>
                    <Art game={play.game} />
                    <span>
                      <strong>{play.game.name}</strong>
                      <small>
                        {timestamp(play.originalDate ?? play.date, prefs)} ·{" "}
                        {duration(play.minutes)}{" "}
                        {!selected.has(id) && " · Outside filters"}
                      </small>
                      {flags.length > 0 && <small>{flags.join(" · ")}</small>}
                    </span>
                  </button>
                  <div className="act-nav">
                    {manual && <small>Manual {manual.action}</small>}
                    {manual && reset(id)}
                    {index > 0 && (
                      <button
                        className="link"
                        disabled={busy}
                        onClick={() =>
                          edit(id, { action: "split", previousUuid: null })
                        }
                      >
                        Split here
                      </button>
                    )}
                    {index === 0 && previous && (
                      <button
                        className="link"
                        disabled={busy}
                        title={
                          previous.game.name +
                          " · " +
                          timestamp(
                            previous.originalDate ?? previous.date,
                            prefs,
                          )
                        }
                        onClick={() =>
                          edit(id, {
                            action: "join",
                            previousUuid: previous.uuid!,
                          })
                        }
                      >
                        Join previous
                      </button>
                    )}
                    <button
                      className="link"
                      disabled={busy}
                      onClick={() =>
                        edit(id, { action: "exclude", previousUuid: null })
                      }
                    >
                      Exclude
                    </button>
                  </div>
                </div>
              ))}
            </article>
          );
        })}
      {pager}
    </>
  );
}
