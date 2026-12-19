import { useId } from "react";
import { Clock3, UsersRound, ChevronRight, Trophy } from "lucide-react";
import { winnersOf } from "@/domain/activity";
import { mission } from "@/domain/contests";
import { Art } from "../art";
import { byFrequency, type Play, type Game } from "@/domain/preview";
import { dateText, numberText, type Preferences } from "@/domain/workspace";
import { inPeriod } from "@/domain/layout";
const format = (minutes: number) =>
  minutes ? `${Math.floor(minutes / 60)}h ${minutes % 60}m` : "—";
export function Spark({ points, color }: { points: number[]; color: string }) {
  const id = useId();
  const max = Math.max(...points, 1),
    min = Math.min(...points);
  const path = points
    .map(
      (y, i) =>
        `${i ? "L" : "M"}${(i * 96) / Math.max(1, points.length - 1)} ${30 - ((y - min) * 26) / (max - min || 1)}`,
    )
    .join(" ");
  return (
    <svg viewBox="0 0 96 40" width="90" height="40" aria-hidden="true">
      <defs>
        <linearGradient id={id} x2="0" y2="1">
          <stop stopColor={color} stopOpacity=".32" />
          <stop offset="1" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={path + " L96 40 H0 Z"} fill={`url(#${id})`} />
      <path
        d={path}
        fill="none"
        stroke={color}
        strokeLinejoin="round"
        strokeWidth="2"
      />
    </svg>
  );
}
export function GameList({
  prefs,
  plays,
  choose,
  limit,
  compare,
}: {
  plays: Play[];
  prefs: Preferences;
  choose: (g: Game) => void;
  limit?: number;
  compare?: { plays: Play[]; name: string };
}) {
  const rows = byFrequency(plays, (p) => [p.game]);
  const before = new Map<number, number>();
  for (const p of compare?.plays ?? [])
    before.set(p.game.id, (before.get(p.game.id) ?? 0) + 1);
  return (
    <div className="games">
      {rows.slice(0, limit).map(({ item, count }) => (
        <button key={item.id} onClick={() => choose(item)}>
          <Art game={item} />
          <span className="min-w-0 flex-1 text-left">
            <strong className="truncate block">{item.name}</strong>
            <span className="track">
              <span style={{ width: `${(100 * count) / rows[0].count}%` }} />
            </span>
          </span>
          <span className="game-count">
            {numberText(count, prefs)} {count === 1 ? "play" : "plays"}
            {compare && (
              <small className="then-count">
                {before.get(item.id)
                  ? numberText(before.get(item.id)!, prefs) +
                    " " +
                    inPeriod(compare.name)
                  : "none " + inPeriod(compare.name)}
              </small>
            )}
          </span>
        </button>
      ))}
    </div>
  );
}
export function Plays({
  prefs,
  plays,
  select,
}: {
  plays: Play[];
  prefs: Preferences;
  select: (p: Play) => void;
}) {
  return (
    <div className="plays">
      {plays.map((p, i) => (
        <button onClick={() => select(p)} key={i}>
          <span className="flex items-center gap-3 min-w-0">
            <Art game={p.game} />
            <strong className="truncate">{p.game.name}</strong>
          </span>
          <span>{dateText(p.date, prefs)}</span>
          <span>
            <UsersRound />
            {p.players.length}
          </span>
          <span>
            <Clock3 />
            {format(p.minutes)}
          </span>
          <Result play={p} />
          <ChevronRight size={16} />
        </button>
      ))}
    </div>
  );
}
// The winners with a trophy, as in Sessions. Team plays show the members of
// the winning team.
function Result({ play }: { play: Play }) {
  const won = play.coop ? mission(play) : undefined;
  const names = play.coop ? [] : winnersOf(play).map((r) => r.name);
  if (play.coop && won === undefined)
    return <span className="truncate">Cooperative</span>;
  if (!play.coop && !names.length) return <span className="truncate">—</span>;
  const text = play.coop
    ? won
      ? "Won together"
      : "Lost together"
    : names.join(", ");
  return (
    <span className="winner" title={text}>
      {(!play.coop || won) && <Trophy aria-hidden />}
      <span className="truncate">{text}</span>
    </span>
  );
}
