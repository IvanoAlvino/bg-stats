import { Temporal } from "@js-temporal/polyfill";
import type { Play, Player } from "./preview";
import { keyFor } from "./workspace.ts";
import { groupBy } from "./contests.ts";

export type Decision = {
  action: "join" | "split" | "exclude";
  previousUuid: string | null;
};
export type Correction = Decision & { playUuid: string };
export function people(plays: Play[]) {
  const seen = new Map<string, Player>();
  for (const p of plays)
    for (const person of p.players)
      if (!person.anonymous) seen.set(keyFor(person), person);
  return [...seen.values()];
}

// An offset identifies an instant. For a wall time in a DST gap or fold,
// preserve the recorded day but never silently guess an elapsed interval.
function clock(play: Play, zone: string) {
  const raw = play.originalDate ?? play.date;
  if (raw.length === 10) return { stamp: raw, issue: "Start time missing" };
  const iso = raw.replace(" ", "T").replace(/(\.\d{9})\d+/, "$1");
  if (/(Z|[+-]\d\d:\d\d)$/.test(iso)) {
    const instant = Temporal.Instant.from(iso);
    return {
      stamp: instant.toZonedDateTimeISO(zone).toPlainDateTime().toString(),
      start: instant.epochMilliseconds,
    };
  }
  let local: Temporal.PlainDateTime;
  try {
    local = Temporal.PlainDateTime.from(iso);
  } catch {
    return { stamp: raw.slice(0, 10), issue: "Start time not readable" };
  }
  const stamp = local.toString();
  try {
    return {
      stamp,
      start: local.toZonedDateTime(zone, { disambiguation: "reject" })
        .epochMilliseconds,
    };
  } catch {
    return { stamp, issue: "Ambiguous or skipped local time" };
  }
}

export function timeline(plays: Play[], zone: string) {
  const rows = plays
    .filter((p) => !p.ignored)
    .map((play) => ({ play, id: play.uuid!, ...clock(play, zone) }));
  // Keep date-only entries separate. Within each day order known instants
  // across a clock change, then break exact ties by stable source UUID.
  const days = groupBy(rows, (r) => r.stamp.slice(0, 10));
  return [...days.keys()].sort().flatMap((day) => {
    const entries = days.get(day)!;
    const ordered = entries
      .filter((e) => e.start !== undefined)
      .sort((a, b) => a.start! - b.start! || a.id.localeCompare(b.id));
    const wall = entries.sort(
      (a, b) => a.stamp.localeCompare(b.stamp) || a.id.localeCompare(b.id),
    );
    let i = 0;
    return wall.map((e) => (e.start === undefined ? e : ordered[i++]));
  });
}
type Entry = ReturnType<typeof timeline>[number];
export type SessionRow = Entry & {
  previous?: Play;
  flags: string[];
  manual?: Decision;
};
function summarize(rows: SessionRow[]) {
  const plays = rows.map((r) => r.play);
  const start = rows[0].start;
  const known =
    start !== undefined &&
    rows.every((r) => r.start !== undefined && r.play.minutes > 0);
  const end = known
    ? rows.reduce(
        (last, r) => Math.max(last, r.start! + r.play.minutes * 60000),
        start,
      )
    : undefined;
  return {
    rows,
    plays,
    people: people(plays),
    end,
    elapsed:
      end !== undefined && start !== undefined
        ? Math.round((end - start) / 60000)
        : undefined,
    minutes: plays.reduce((sum, p) => sum + p.minutes, 0),
  };
}
export function sessions(entries: Entry[], corrections: Correction[]) {
  const decisions = new Map(corrections.map((c) => [c.playUuid, c]));
  const orphaned = new Set(corrections);
  const excluded: Play[] = [];
  const groups: SessionRow[][] = [];
  let previous: Entry | undefined;
  // The latest known end of the plays in the current session.
  let reach: number | undefined;
  for (const entry of entries) {
    const { id, play, start, issue } = entry;
    const manual = decisions.get(id);
    if (manual?.action === "exclude") {
      excluded.push(play);
      orphaned.delete(manual);
      continue;
    }
    const flags: string[] = [];
    if (issue) flags.push(issue);
    if (!play.minutes) flags.push("Duration missing");
    const prior = previous?.play;
    const same =
      !!play.place &&
      !!prior?.place &&
      keyFor(play.place) === keyFor(prior.place);
    const shared =
      same &&
      people([play]).some((p) =>
        prior!.players.some(
          (other) => !other.anonymous && keyFor(p) === keyFor(other),
        ),
      );
    let joins = false;
    if (prior && previous?.start !== undefined && start !== undefined) {
      const ended = previous.start + prior.minutes * 60000;
      reach = Math.max(reach ?? ended, ended);
      const gap = (start - reach) / 60000;
      if (start === previous.start) flags.push("Same start time");
      joins = shared && gap <= 90;
      if (joins && !prior.minutes) flags.push("Gap estimated from start");
      if (joins && gap < 0) flags.push("Overlapping plays");
    }
    if (manual) {
      if (manual.action === "split") {
        joins = false;
        orphaned.delete(manual);
      } else if (manual.previousUuid === previous?.id) {
        joins = true;
        orphaned.delete(manual);
      } else flags.push("Join needs review");
    }
    if (!joins) {
      groups.push([]);
      reach = undefined;
    }
    groups.at(-1)!.push({ ...entry, previous: prior, flags, manual });
    previous = entry;
  }
  return {
    sessions: groups.map(summarize).reverse(),
    excluded,
    orphaned: [...orphaned],
  };
}
