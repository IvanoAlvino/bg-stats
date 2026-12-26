import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import { PlayerName } from "../avatar";
import {
  ImageOff,
  MapPin,
  CalendarDays,
  Clock3,
  Trophy,
  X,
} from "lucide-react";
import { timestamp } from "@/domain/workspace";
import { assignCells } from "@/domain/explorer";
import type { Play, PlayExtras, Standing } from "@/domain/preview";
import { Art } from "../art";
import { duration, LinkTo, useExplorer } from "./shared";

const Changes = dynamic(
  () => import("../analytics/rankings").then((m) => m.Changes),
  { loading: () => <p>Calculating ratings…</p> },
);
/** A team of the play, with a color tone that the standings and the score sheet share. */
type Team = {
  id: string;
  /** "Team 1", from the team value "0". */
  number: string;
  /** The shared team role (for example a faction), else the number. */
  name: string;
  members: Standing[];
  tone: number;
};
const tones = 6;
/** Highest score first. The recorded rank only breaks ties and fills gaps. */
function byScore(a: Standing, b: Standing) {
  const points = (r: Standing) =>
    r.score?.trim() && Number.isFinite(Number(r.score))
      ? Number(r.score)
      : null;
  const pa = points(a),
    pb = points(b);
  if (pa !== pb) return pa === null ? 1 : pb === null ? -1 : pb - pa;
  return (a.rank ?? Number.MAX_VALUE) - (b.rank ?? Number.MAX_VALUE);
}
function teamsOf(results: Standing[]): Team[] {
  const found = new Map<string, Standing[]>();
  for (const r of results)
    if (r.team) found.set(r.team, [...(found.get(r.team) ?? []), r]);
  return [...found]
    .map(([id, members], i) => {
      const number = /^\d+$/.test(id) ? "Team " + (Number(id) + 1) : id;
      const roles = new Set(members.map((m) => m.teamRole).filter(Boolean));
      return {
        id,
        number,
        name: roles.size === 1 ? [...roles][0]! : number,
        members,
        tone: i % tones,
      };
    })
    .sort((a, b) => byScore(a.members[0], b.members[0]));
}
/**
 * The role of a participant. A team role that is already the team name
 * (for example a faction shared by the team) does not show again.
 */
function roleOf(r: Standing, team?: Team) {
  const own = r.teamRole && r.teamRole !== team?.name ? r.teamRole : "";
  return [r.role, own].filter(Boolean).join(" · ");
}

/**
 * A role label. With a tone it looks like a team label (colored dot and
 * tint), so plays without teams use the same color language per player.
 */
function RoleChip({ label, tone }: { label: string; tone?: number }) {
  if (tone === undefined) return <span className="role-chip">{label}</span>;
  return (
    <span className={"team-chip tone-" + tone}>
      <i aria-hidden />
      {label}
    </span>
  );
}
/** In plays without teams, each participant gets a color by recorded order. */
const playerTone = (results: Standing[], r: Standing) =>
  results.indexOf(r) % tones;

/** compact: only the team name, for narrow places such as a column header. */
function TeamChip({ team, compact }: { team: Team; compact?: boolean }) {
  return (
    <span
      className={"team-chip tone-" + team.tone}
      title={
        team.name !== team.number ? team.name + " · " + team.number : undefined
      }
    >
      <i aria-hidden />
      {team.name}
      {!compact && team.name !== team.number && <small>{team.number}</small>}
    </span>
  );
}

function Breakdown({
  data,
  results,
}: {
  data: PlayExtras;
  results: Standing[];
}) {
  const rows = data.rows && assignCells(data.rows, results);
  const unresolved = rows?.some((row) =>
    row.cells.some((c) => c.position === null),
  );
  // Team members share their values, so a team play shows one column per team.
  const teams = teamsOf(results);
  const columns = teams.length
    ? teams.map((t) => ({
        id: "team " + t.id,
        position: t.members[0].position,
        total: t.members[0].score,
        winner: t.members.some((m) => m.winner),
        tone: t.tone as number | undefined,
        title: t.name + ": " + t.members.map((m) => m.player.name).join(", "),
        head: (
          <>
            <TeamChip team={t} compact />
            <small>{t.members.map((m) => m.player.name).join(", ")}</small>
          </>
        ),
      }))
    : [...results].sort(byScore).map((r) => ({
        id: "player " + r.position,
        position: r.position,
        total: r.score,
        winner: r.winner,
        tone: r.role
          ? playerTone(results, r)
          : (undefined as number | undefined),
        title: r.role ? r.player.name + ": " + r.role : r.player.name,
        // Same layout as a team column: the colored role, the name below.
        head: r.role ? (
          <>
            <RoleChip label={r.role} tone={playerTone(results, r)} />
            <small>
              <PlayerName player={r.player} />
            </small>
          </>
        ) : (
          <PlayerName player={r.player} />
        ),
      }));
  const toneOf = (tone?: number) =>
    tone === undefined ? undefined : "team-col";
  return (
    <>
      {/* The score sheet shows only when at least one cell has a value. */}
      {!!rows?.some((r) => r.cells.some((c) => c.value !== null)) && (
        <article>
          <h2>Score sheet</h2>
          {data.variant && <p>{data.variant}</p>}
          {
            <div
              className="table-box score-sheet"
              role="region"
              aria-label="Score sheet"
              tabIndex={0}
            >
              <table>
                <thead>
                  <tr>
                    <th>Category</th>
                    {columns.map((c) => (
                      <th key={c.id} title={c.title} className={toneOf(c.tone)}>
                        {c.head}
                      </th>
                    ))}
                    {unresolved && <th>Unassigned</th>}
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row, i) => {
                    const cells = [
                      ...columns.map((c) => c.position),
                      ...(unresolved ? [null] : []),
                    ].map(
                      (position) =>
                        row.cells
                          .filter((c) => c.position === position)
                          .map((c) => c.value ?? "—")
                          .join(" / ") || "—",
                    );
                    // The highest number in a row stands out.
                    const numbers = cells.map(Number).filter(Number.isFinite);
                    const best =
                      numbers.length > 1 ? Math.max(...numbers) : NaN;
                    return (
                      <tr key={i}>
                        <th>
                          {row.label}
                          {row.section && <small>{row.section}</small>}
                        </th>
                        {cells.map((text, j) => (
                          <td
                            key={j}
                            className={
                              [
                                toneOf(columns[j]?.tone),
                                Number(text) === best ? "best" : "",
                              ]
                                .filter(Boolean)
                                .join(" ") || undefined
                            }
                          >
                            {text}
                          </td>
                        ))}
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot>
                  <tr>
                    <th>Total</th>
                    {columns.map((c) => (
                      <td
                        key={c.id}
                        className={
                          [toneOf(c.tone), c.winner ? "best" : ""]
                            .filter(Boolean)
                            .join(" ") || undefined
                        }
                      >
                        {c.total ?? "—"}
                      </td>
                    ))}
                    {unresolved && <td>—</td>}
                  </tr>
                </tfoot>
              </table>
            </div>
          }
          {unresolved && (
            <p>Some cells could not be matched to a single participant.</p>
          )}
        </article>
      )}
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
          <a className="link" href="/?fresh">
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

export function PlayDetails({
  play,
  close,
}: {
  play: Play;
  /** Shown as an X button in the top right corner of the card. */
  close?: () => void;
}) {
  const [showRatings, setShowRatings] = useState(false);
  const { prefs, open } = useExplorer();
  const copy = play.game.copies?.find((c) => c.uuid === play.copyUuid);
  const results: Standing[] =
    play.results ??
    play.players.map((player, position) => ({
      position,
      player,
      npc: false,
      winner: play.winners.includes(player),
    }));
  // In team plays, members of a team stay together and share the team color.
  const teams = teamsOf(results);
  const teamOf = new Map(
    teams.flatMap((t) => t.members.map((m) => [m.position, t] as const)),
  );
  const ordered = teams.length
    ? [
        ...teams.flatMap((t) => t.members),
        ...results.filter((r) => !teamOf.has(r.position)).sort(byScore),
      ]
    : [...results].sort(byScore);
  // Columns that nobody in this play has stay hidden.
  const roles = results.some((r) => roleOf(r, teamOf.get(r.position)));
  return (
    <div className="detail-stack play-card">
      {close && (
        <button className="icon popup-close" aria-label="Close" onClick={close}>
          <X size={18} />
        </button>
      )}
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
            className="table-box standings"
            role="region"
            aria-label="Standings"
            tabIndex={0}
          >
            <table>
              <thead>
                <tr>
                  {/* Facts first, then the labels that describe a participant. */}
                  {[
                    "Participant",
                    "Score",
                    "Winner",
                    ...(teams.length ? ["Team"] : []),
                    ...(roles ? ["Role"] : []),
                  ].map((t) => (
                    <th key={t}>{t}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {ordered.map((r) => {
                  const team = teamOf.get(r.position);
                  return (
                    <tr
                      key={r.position}
                      className={r.winner ? "winner-row" : undefined}
                    >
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
                      <td className="score">{r.score ?? "—"}</td>
                      <td>
                        {r.winner === undefined ? (
                          <span className="muted">—</span>
                        ) : r.winner ? (
                          <span className="winner-badge">
                            <Trophy size={14} aria-hidden />
                            Winner
                          </span>
                        ) : (
                          <span className="muted">No</span>
                        )}
                      </td>
                      {teams.length > 0 && (
                        <td>
                          {team ? (
                            <TeamChip team={team} />
                          ) : (
                            <span className="muted">—</span>
                          )}
                        </td>
                      )}
                      {roles && (
                        <td>
                          {roleOf(r, team) ? (
                            <RoleChip
                              label={roleOf(r, team)}
                              tone={
                                teams.length
                                  ? undefined
                                  : playerTone(results, r)
                              }
                            />
                          ) : (
                            <span className="muted">—</span>
                          )}
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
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
