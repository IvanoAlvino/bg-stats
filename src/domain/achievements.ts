import { timeline } from "./sessions.ts";
import type { Player, Play } from "./preview";
import { keyFor } from "./workspace.ts";
import { contest, mission } from "./contests.ts";

export const tiers = ["Bronze", "Silver", "Gold"] as const;
function badge(
  name: string,
  category: string,
  description: string,
  targets: number[],
  rows: Play[],
  value: (p: Play) => number,
) {
  let total = 0;
  const evidence: Play[] = [];
  const awards: { date: string; size: number }[] = [];
  for (const p of rows) {
    const delta = value(p);
    if (!delta) continue;
    total += delta;
    evidence.push(p);
    while (awards.length < targets.length && total >= targets[awards.length])
      awards.push({ date: p.date, size: evidence.length });
  }
  return {
    name,
    category,
    description,
    total,
    evidence,
    levels: targets.map((target, i) => ({
      target,
      tier: tiers[i],
      unlock: awards[i],
    })),
  };
}
function distinct(keys: (p: Play) => string[]) {
  const seen = new Set<string>();
  return (p: Play) => {
    const start = seen.size;
    for (const value of keys(p)) seen.add(value);
    return seen.size - start;
  };
}
// Within a local day use the same ordering as session history.
// An evidence prefix stops at the play which unlocked the tier.
export function achievements(plays: Play[], me?: Player, timeZone = "UTC") {
  const rows = timeline(plays, timeZone).map((entry) => entry.play);
  const awards = [
    badge(
      "At the table",
      "Activity",
      "Recorded plays",
      [10, 100, 500],
      rows,
      () => 1,
    ),
    badge(
      "Regular player",
      "Activity",
      "Different days played",
      [7, 30, 100],
      rows,
      distinct((p) => [p.date]),
    ),
    badge(
      "Time well spent",
      "Activity",
      "Recorded minutes",
      [600, 3000, 12000],
      rows,
      (p) => p.minutes,
    ),
    badge(
      "Game explorer",
      "Variety",
      "Different primary games",
      [5, 25, 100],
      rows,
      distinct((p) => [keyFor(p.game)]),
    ),
    badge(
      "Change of scenery",
      "Variety",
      "Different known locations",
      [2, 5, 10],
      rows,
      distinct((p) => (p.place ? [keyFor(p.place)] : [])),
    ),
    badge(
      "Better together",
      "Teamwork",
      "Cooperative victories",
      [1, 10, 50],
      rows,
      (p) => Number(p.coop && mission(p) === true),
    ),
  ];
  if (me) {
    const mine = rows.filter((p) =>
      p.players.some((person) => keyFor(person) === keyFor(me)),
    );
    awards.push(
      badge(
        "Good company",
        "Personal",
        "Identified people you played with",
        [3, 10, 25],
        mine,
        distinct((p) =>
          p.players
            .filter((a) => !a.anonymous && keyFor(a) !== keyFor(me))
            .map(keyFor),
        ),
      ),
      badge(
        "Victory lap",
        "Personal",
        "Individual wins including shared wins",
        [1, 25, 100],
        mine,
        (p) =>
          Number(
            !p.teams &&
              contest(p).sides.some(
                (s) =>
                  s.won &&
                  s.members.some((r) => keyFor(r.player) === keyFor(me)),
              ),
          ),
      ),
    );
  }
  return awards;
}
