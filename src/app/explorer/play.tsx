import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import { ImageOff, MapPin, CalendarDays, Clock3 } from "lucide-react";
import { timestamp } from "@/domain/workspace";
import type { Play, PlayExtras, Standing } from "@/domain/preview";
import { Art } from "../art";
import { duration, LinkTo, useExplorer } from "./shared";

const Changes = dynamic(
  () => import("../analytics/rankings").then((m) => m.Changes),
  { loading: () => <p>Calculating ratings…</p> },
);
function Breakdown({
  data,
  results,
}: {
  data: PlayExtras;
  results: Standing[];
}) {
  const rows = data.rows;
  const unresolved = rows?.some((row) =>
    row.cells.some((c) => c.position === null),
  );
  return (
    <>
      <article>
        <h2>Score sheet</h2>
        {data.variant && <p>{data.variant}</p>}
        {!rows?.length ? (
          <p>
            {rows
              ? "The imported template has no rows."
              : "No supported score sheet was recorded."}
          </p>
        ) : (
          <div
            className="table-box"
            role="region"
            aria-label="Score sheet"
            tabIndex={0}
          >
            <table>
              <thead>
                <tr>
                  <th>Category</th>
                  {results.map((r) => (
                    <th key={r.position}>{r.player.name}</th>
                  ))}
                  {unresolved && <th>Unassigned</th>}
                </tr>
              </thead>
              <tbody>
                {rows.map((row, i) => (
                  <tr key={i}>
                    <th>
                      <small>{row.section}</small>
                      {row.label}
                    </th>
                    {[
                      ...results.map((r) => r.position),
                      ...(unresolved ? [null] : []),
                    ].map((position) => (
                      <td key={position ?? "unknown"}>
                        {row.cells
                          .filter((c) => c.position === position)
                          .map((c) => c.value ?? "—")
                          .join(" / ") || "—"}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <th>Recorded total</th>
                  {results.map((r) => (
                    <td key={r.position}>{r.score ?? "—"}</td>
                  ))}
                  {unresolved && <td>—</td>}
                </tr>
              </tfoot>
            </table>
          </div>
        )}
        {unresolved && (
          <p>Some cells could not be matched to a single participant.</p>
        )}
      </article>
      <article>
        <h2>Notes</h2>
        <p className="notes">{data.notes || "No notes recorded."}</p>
        <div className="photo-state">
          <ImageOff size={17} />
          {data.photoCount === 0
            ? "No photos recorded."
            : data.photoCount
              ? data.photoCount +
                (data.photoCount === 1
                  ? " photo reference"
                  : " photo references") +
                " · Images unavailable in the backup."
              : "Photos unavailable in this import."}
        </div>
      </article>
    </>
  );
}

function ExtraDetails({ play, results }: { play: Play; results: Standing[] }) {
  const { revision } = useExplorer();
  const [details, setDetails] = useState(play.extras);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!revision || !play.uuid) return;
    const controller = new AbortController();
    async function load() {
      try {
        const res = await fetch(
          "/api/plays/" +
            encodeURIComponent(play.uuid!) +
            "?revision=" +
            revision,
          { signal: controller.signal, cache: "no-store" },
        );
        if (res.status === 409) {
          setError("Library changed. Reload to view the new import.");
          return;
        }
        if (!res.ok) throw Error();
        setDetails(await res.json());
      } catch {
        if (!controller.signal.aborted)
          setError("Couldn’t load the score sheet and notes.");
      }
    }
    void load();
    return () => controller.abort();
  }, [revision, play.uuid, attempt]);
  if (error)
    return (
      <article role="alert">
        {error}{" "}
        {error.includes("Reload") ? (
          <a className="link" href="/">
            Reload
          </a>
        ) : (
          <button
            className="link"
            onClick={() => {
              setError("");
              setAttempt(attempt + 1);
            }}
          >
            Retry
          </button>
        )}
      </article>
    );
  if (!details && revision)
    return <article role="status">Loading score sheet and notes…</article>;
  return <Breakdown data={details ?? {}} results={results} />;
}

export function PlayDetails({ play }: { play: Play }) {
  const [showRatings, setShowRatings] = useState(false);
  const { prefs, open, showSession } = useExplorer();
  const copy = play.game.copies?.find((c) => c.uuid === play.copyUuid);
  const results: Standing[] =
    play.results ??
    play.players.map((player, position) => ({
      position,
      player,
      npc: false,
      winner: play.winners.includes(player),
    }));
  return (
    <div className="detail-stack">
      <article className="identity">
        <Art game={play.game} />
        <div>
          <h2>
            <LinkTo kind="games" item={play.game} />
          </h2>
          <div className="facts">
            <span>
              <CalendarDays />
              {timestamp(play.originalDate ?? play.date, prefs)}
            </span>
            <span>
              <Clock3 />
              {play.minutes ? duration(play.minutes) : "Duration unknown"}
            </span>
            <span>
              <MapPin />
              {play.place ? (
                <LinkTo kind="locations" item={play.place} />
              ) : (
                "Location unknown"
              )}
            </span>
          </div>
          <p>
            {[
              play.ignored ? "Ignored play" : "",
              play.coop ? "Cooperative" : "",
              play.teams ? "Team play" : "",
              play.board,
              !copy && "No linked copy",
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>
          {!play.ignored && play.uuid && (
            <button className="link" onClick={() => showSession(play.uuid!)}>
              View session
            </button>
          )}
          {copy && (
            <button
              className="link"
              onClick={() =>
                open({ kind: "games", item: play.game, copy: copy.uuid })
              }
            >
              Copy {(play.game.copies?.indexOf(copy) ?? 0) + 1} ·{" "}
              {copy.edition ?? "Unknown edition"}
            </button>
          )}
          {!!play.expansions?.length && (
            <div className="facts">
              Expansions{" "}
              {play.expansions.map((g) => (
                <LinkTo kind="games" key={g.id} item={g} />
              ))}
            </div>
          )}
        </div>
      </article>
      <article>
        <h2>Standings</h2>
        {!results.length ? (
          <p>No participants recorded.</p>
        ) : (
          <div
            className="table-box"
            role="region"
            aria-label="Standings"
            tabIndex={0}
          >
            <table>
              <thead>
                <tr>
                  {[
                    "Participant",
                    "Rank",
                    "Score",
                    "Winner",
                    "Role",
                    "Team",
                    "Seat",
                  ].map((t) => (
                    <th key={t}>{t}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {results.map((r) => (
                  <tr key={r.position}>
                    <th>
                      {r.npc ? (
                        r.player.name + " · NPC"
                      ) : (
                        <LinkTo kind="players" item={r.player} />
                      )}
                      <small>
                        {[
                          r.starting ? "Started" : "",
                          r.first ? "First play" : "",
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </small>
                    </th>
                    <td>{r.rank ?? "—"}</td>
                    <td>{r.score ?? "—"}</td>
                    <td>
                      {r.winner === undefined ? (
                        "—"
                      ) : r.winner ? (
                        <b className="won">Yes</b>
                      ) : (
                        "No"
                      )}
                    </td>
                    <td>{r.role ?? "—"}</td>
                    <td>
                      {[r.team, r.teamRole].filter(Boolean).join(" · ") || "—"}
                    </td>
                    <td>{r.seat ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p>
          — means unavailable. Ranks, winners and final scores are shown as
          recorded.
        </p>
      </article>
      {!play.ignored && !play.coop && (
        <article>
          <button
            className="link"
            aria-expanded={showRatings}
            onClick={() => setShowRatings(!showRatings)}
          >
            {showRatings ? "Hide rating changes" : "Show rating changes"}
          </button>
          {showRatings && <Changes play={play} />}
        </article>
      )}
      <ExtraDetails key={play.uuid} play={play} results={results} />
    </div>
  );
}
