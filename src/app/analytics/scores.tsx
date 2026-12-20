import { useEffect, useMemo, useRef, useState } from "react";
import {
  averageMinutes,
  byPlayerCount,
  distribution,
  scoreSummary,
  scoring,
  type Score,
} from "@/domain/scores";
import { groupBy } from "@/domain/contests";
import { byFrequency, type Play, type SheetRow } from "@/domain/preview";
import { dateText, keyFor } from "@/domain/workspace";
import {
  LabeledSelect,
  Switch,
  duration,
  useExplorer,
} from "../explorer/shared";
import { ChevronDown, Table2 } from "lucide-react";
import { DataTable, type Column } from "../ui/table";
import { Modal } from "../workspace-dialogs";
import Trend from "../trend";
import { Evidence, Person, useFormat } from "./shared";

const mean = (rows: { value: number }[]) =>
  distribution(rows.map((r) => r.value))?.mean;
function useSheets(game: number) {
  const { revision } = useExplorer();
  const [data, setData] = useState<Map<string, SheetRow[]>>();
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!revision) return;
    const controller = new AbortController();
    setError("");
    fetch("/api/analytics/sheets?game=" + game + "&revision=" + revision, {
      signal: controller.signal,
      cache: "no-store",
    })
      .then(async (response) => {
        if (response.status === 409) {
          setError("Library changed. Reload to see the latest scores.");
          return;
        }
        if (!response.ok) throw Error();
        const items: { uuid: string; rows: SheetRow[] }[] =
          await response.json();
        setData(new Map(items.map((item) => [item.uuid, item.rows])));
      })
      .catch(() => {
        if (!controller.signal.aborted)
          setError("Couldn’t load the score sheets.");
      });
    return () => controller.abort();
  }, [game, revision, attempt]);
  return {
    data,
    error,
    loading: revision && !data,
    retry: () => setAttempt((n) => n + 1),
  };
}

const distinct = (values: (string | undefined)[]) =>
  [...new Set(values.flatMap((v) => (v ? [v] : [])))].sort((a, b) =>
    a.localeCompare(b, "en", { numeric: true }),
  );
const all = { value: "", label: "All" };
/** The board field lists several boards with this separator. */
const boardSeparator = /\s*／\s*/;
/** Every board and variant of a play, one by one. */
const partsOf = (p: Play) => [
  ...new Set(
    [...(p.board?.split(boardSeparator) ?? []), p.variant ?? ""]
      .map((v) => v.trim())
      .filter(Boolean),
  ),
];
const partPrefix = "part:";

/**
 * The score filters of one game: number of players, board, variant and
 * expansion. The choices are in the view, so each card of a page that uses
 * this scope shows the same plays.
 */
export function useScoreScope(plays: Play[]) {
  const { view, update } = useExplorer();
  const counts = [...new Set(plays.map((p) => p.players.length))].sort(
    (a, b) => a - b,
  );
  const boards = distinct(plays.map((p) => p.board)),
    parts = distinct(plays.flatMap(partsOf)),
    variants = distinct(plays.map((p) => p.variant)),
    expansions = byFrequency(plays, (p) => p.expansions ?? []);
  // A choice from another game does not apply to this game.
  const count = counts.find((n) => n === view.scorePlayers),
    board = [...boards, ...parts.map((b) => partPrefix + b)].find(
      (b) => b === view.scoreBoard,
    ),
    variant = variants.find((v) => v === view.scoreVariant),
    expansion = expansions.find(
      (e) => keyFor(e.item) === view.scoreExpansion,
    )?.item;
  /** The plays in all filters except the number of players. */
  const others = plays.filter(
    (p) =>
      (!board ||
        (board.startsWith(partPrefix)
          ? partsOf(p).includes(board.slice(partPrefix.length))
          : p.board === board)) &&
      (!variant || p.variant === variant) &&
      (!expansion || p.expansions?.some((g) => g.id === expansion.id)),
  );
  const scoped = others.filter(
    (p) => count === undefined || p.players.length === count,
  );
  return {
    plays,
    counts,
    boards,
    parts,
    variants,
    expansions,
    count,
    board,
    variant,
    expansion,
    others,
    scoped,
    filtered: scoped.length !== plays.length,
    /** There is something to select. */
    bar:
      counts.length > 1 ||
      boards.length > 1 ||
      parts.length > 1 ||
      variants.length > 1 ||
      expansions.length > 0,
    setCount: (n?: number) => update({ scorePlayers: n }),
    clear: () =>
      update({
        scorePlayers: undefined,
        scoreBoard: undefined,
        scoreVariant: undefined,
        scoreExpansion: undefined,
      }),
  };
}
export type ScoreScope = ReturnType<typeof useScoreScope>;

type TableChoice = { value: string; label: string; plays: Play[] };
type TableTab = { name: string; caption?: string; choices: TableChoice[] };
/**
 * A select whose options are the rows of a small table (the name, the
 * average time and the number of plays), in one or more tabs.
 */
function TableSelect({
  label,
  value,
  tabs,
  total,
  set,
}: {
  label: string;
  value: string;
  tabs: TableTab[];
  /** The plays of the "All" row. */
  total: Play[];
  set: (v: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const holding = tabs.findIndex((t) =>
    t.choices.some((c) => c.value === value),
  );
  const [chosen, setChosen] = useState(0);
  const tab = tabs[holding >= 0 && !open ? holding : chosen] ?? tabs[0];
  const rows: TableChoice[] = [
    { value: "", label: "All", plays: total },
    ...tab.choices,
  ];
  const shown =
    tabs.flatMap((t) => t.choices).find((c) => c.value === value)?.label ??
    "All";
  const trigger = () =>
    root.current?.querySelector<HTMLElement>(".table-select-button");
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", away);
    return () => document.removeEventListener("pointerdown", away);
  }, [open]);
  const pick = (v: string) => {
    set(v);
    setOpen(false);
    trigger()?.focus();
  };
  return (
    <div
      className="table-select"
      ref={root}
      onKeyDown={(e) => {
        if (e.key === "Escape" && open) {
          e.stopPropagation();
          setOpen(false);
          trigger()?.focus();
        }
      }}
    >
      <button
        type="button"
        className="table-select-button"
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => {
          if (!open) setChosen(Math.max(holding, 0));
          setOpen(!open);
        }}
      >
        <span>{label}</span>
        <strong>{shown}</strong>
        <ChevronDown size={15} aria-hidden />
      </button>
      {open && (
        <div className="table-select-menu">
          {tabs.length > 1 && (
            <div className="table-select-tabs" role="tablist">
              {tabs.map((t, n) => (
                <button
                  key={t.name}
                  type="button"
                  role="tab"
                  aria-selected={t === tab}
                  onClick={() => setChosen(n)}
                >
                  {t.name}
                </button>
              ))}
            </div>
          )}
          {tab.caption && <p className="table-select-caption">{tab.caption}</p>}
          <table role="listbox" aria-label={tab.name}>
            <thead>
              <tr>
                <th scope="col">{tab.name}</th>
                <th scope="col">Average time</th>
                <th scope="col">Plays</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const time = averageMinutes(r.plays).mean;
                const on = r.value === value;
                return (
                  <tr
                    key={r.value}
                    role="option"
                    aria-selected={on}
                    className={on ? "picked" : undefined}
                  >
                    <td>
                      <button
                        type="button"
                        autoFocus={on}
                        onClick={() => pick(r.value)}
                      >
                        {r.label}
                      </button>
                    </td>
                    <td>
                      {time === undefined ? "—" : duration(Math.round(time))}
                    </td>
                    <td>{r.plays.length}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

export function ScoreFilters({ scope }: { scope: ScoreScope }) {
  const { update } = useExplorer();
  const { plays, counts, boards, parts, variants, expansions, scoped } = scope;
  const { count, board, variant, expansion, filtered } = scope;
  if (!scope.bar) return null;
  return (
    <article className="score-filters">
      <div className="toolbar">
        {counts.length > 1 && <span className="filter-label">Players</span>}
        {counts.length > 1 && (
          <Switch
            name="Number of players"
            options={["All", ...counts.map(String)]}
            selected={count === undefined ? "All" : String(count)}
            set={(v) => scope.setCount(v === "All" ? undefined : Number(v))}
          />
        )}
        {(boards.length > 1 || parts.length > 1) && (
          <TableSelect
            label="Board"
            value={board ?? ""}
            set={(v) => update({ scoreBoard: v || undefined })}
            total={plays}
            tabs={[
              {
                name: "Boards/Variants",
                choices: parts.map((b) => ({
                  value: partPrefix + b,
                  label: b,
                  plays: plays.filter((p) => partsOf(p).includes(b)),
                })),
              },
              {
                name: "Played sets",
                caption:
                  "A played set is a combination of boards/variants used in a play",
                choices: boards.map((b) => ({
                  value: b,
                  label: b.split(boardSeparator).join(" + "),
                  plays: plays.filter((p) => p.board === b),
                })),
              },
            ]}
          />
        )}
        {variants.length > 1 && (
          <LabeledSelect
            label="Variant"
            value={variant ?? ""}
            set={(v) => update({ scoreVariant: v || undefined })}
            choices={[all, ...variants.map((v) => ({ value: v, label: v }))]}
          />
        )}
        {expansions.length > 0 && (
          <LabeledSelect
            label="Expansion"
            value={expansion ? keyFor(expansion) : ""}
            set={(v) => update({ scoreExpansion: v || undefined })}
            choices={[
              all,
              ...expansions.map(({ item, count }) => ({
                value: keyFor(item),
                label: item.name + " (" + count + ")",
              })),
            ]}
          />
        )}
        <p className="ml-auto">
          {filtered
            ? scoped.length + " of " + plays.length + " plays"
            : plays.length + (plays.length === 1 ? " play" : " plays")}
          {filtered && (
            <>
              {" · "}
              <button className="link" onClick={scope.clear}>
                Clear
              </button>
            </>
          )}
        </p>
      </div>
    </article>
  );
}

type CountRow = ReturnType<typeof byPlayerCount>[number];
export function ScoreSummary({ scope }: { scope: ScoreScope }) {
  const { open } = useExplorer(),
    { num, date } = useFormat();
  const { scoped: plays, others, count } = scope;
  const [categories, setCategories] = useState(false);
  const game = plays[0].game;
  const { scores } = scoring(plays, new Map());
  const playLink = (p: Play, text: string) => (
    <button className="link" onClick={() => open({ kind: "play", play: p })}>
      {text}
    </button>
  );
  const summary = scoreSummary(scores),
    time = averageMinutes(plays);
  const bars: { label: string; value?: number; from?: Score }[] = [
    { label: "Top score", from: summary.top },
    { label: "Highest losing", from: summary.highestLosing },
    { label: "Average winning", value: summary.averageWinning },
    { label: "Average score", value: summary.average },
    { label: "Lowest winning", from: summary.lowestWinning },
    { label: "Lowest score", from: summary.lowest },
  ];
  const longest = Math.max(summary.top?.value ?? 0, 0);
  const byCount = byPlayerCount(others, scoring(others, new Map()).scores);
  const points = byCount.some((r) => r.average !== undefined);
  const columns: Column<CountRow>[] = [
    {
      label: "Players",
      sort: (r) => r.players,
      cell: (r) => (
        <button
          className="link"
          aria-pressed={r.players === count}
          onClick={() =>
            scope.setCount(r.players === count ? undefined : r.players)
          }
        >
          {r.players}
        </button>
      ),
    },
    {
      label: "Average time",
      sort: (r) => r.time.mean,
      cell: (r) =>
        r.time.mean === undefined ? "—" : duration(Math.round(r.time.mean)),
    },
    ...(points
      ? ([
          {
            label: "Average score",
            sort: (r) => r.average,
            cell: (r) => num(r.average),
          },
          {
            label: "Average winning",
            sort: (r) => r.averageWinning,
            cell: (r) => num(r.averageWinning),
          },
        ] as Column<CountRow>[])
      : []),
    {
      label: "Plays",
      sort: (r) => r.plays.length,
      cell: (r) => (
        <Evidence
          title={game.name + " · " + r.players + " players"}
          rows={r.plays}
        />
      ),
    },
  ];
  return (
    <article>
      <div className="heading">
        <h2>Score summary</h2>
        {!!scores.length && (
          <button
            className="icon"
            aria-label="Scoring categories"
            title="Scoring categories"
            onClick={() => setCategories(true)}
          >
            <Table2 aria-hidden="true" />
          </button>
        )}
      </div>
      {scores.length ? (
        <div className="score-bars">
          {bars.map(({ label, value, from }) => {
            const v = from?.value ?? value;
            return (
              <div key={label}>
                <span>{label}</span>
                <i>
                  {v !== undefined && (
                    <b
                      style={{
                        width:
                          (longest ? Math.max(v, 0) / longest : 0) * 100 + "%",
                      }}
                    />
                  )}
                </i>
                <strong>
                  {from ? playLink(from.play, num(from.value)) : num(v)}
                </strong>
                <small>
                  {from && from.player.name + " · " + date(from.play)}
                </small>
              </div>
            );
          })}
        </div>
      ) : (
        <p>No numeric scores in these plays.</p>
      )}
      <p className="score-time">
        Average time{" "}
        <strong>
          {time.mean === undefined ? "—" : duration(Math.round(time.mean))}
        </strong>{" "}
        · {time.timed} {time.timed === 1 ? "timed play" : "timed plays"}
      </p>
      {byCount.length > 1 && (
        <>
          <h3>By number of players</h3>
          <p>Select a number to filter the statistics.</p>
          <DataTable
            name="By number of players"
            columns={columns}
            rows={byCount}
            rowKey={(r) => r.players}
            rowClass={(r) => (r.players === count ? "picked" : undefined)}
          />
        </>
      )}
      {categories && (
        <CategoriesDialog
          plays={plays}
          note={
            count === undefined
              ? "All numbers of players"
              : count + (count === 1 ? " player" : " players")
          }
          close={() => setCategories(false)}
        />
      )}
    </article>
  );
}

export function ScoreHistory({ plays }: { plays: Play[] }) {
  const { view, update, open, library, prefs } = useExplorer(),
    { num } = useFormat();
  const { scores } = scoring(plays, new Map());
  const records = [
    ...groupBy(
      scores.filter((s) => !s.player.anonymous),
      (s) => s.player.id,
    ).values(),
  ];
  const people = records.map((list) => list[0].player);
  const person =
    people.find((p) => p.id === (view.focusPlayer ?? library.me?.id)) ??
    people[0];
  const history = records.find((r) => r[0].player.id === person?.id) ?? [];
  // The chart starts again only when the scores change.
  const signature = history.map((h) => h.play.uuid + ":" + h.value).join();
  const line = useMemo(() => {
    const seen = new Map<string, number>();
    return {
      // Two plays on one day need different labels.
      labels: history.map((h) => {
        const day = dateText(h.play.date, prefs);
        const n = (seen.get(day) ?? 0) + 1;
        seen.set(day, n);
        return n > 1 ? day + " (" + n + ")" : day;
      }),
      points: history.map((h) => h.value),
      pick: (index: number) =>
        open({ kind: "play", play: history[index].play }),
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signature, prefs.dateFormat]);
  if (!person) return null;
  return (
    <article>
      <div className="a-controls">
        <h2>Score history</h2>
        <Person
          label="Score history player"
          value={person.id}
          people={people}
          set={(focusPlayer) => update({ focusPlayer })}
        />
      </div>
      <p>
        {person.name} · {history.length} scores · Mean {num(mean(history))} ·
        Oldest to newest. Select a point to open its play.
      </p>
      <div className="score-line">
        <Trend
          labels={line.labels}
          points={line.points}
          unit="Score"
          theme={prefs.theme}
          pick={line.pick}
        />
      </div>
    </article>
  );
}

type CategoryRow = {
  id: string;
  label: string;
  plays: Play[];
  figures: ReturnType<typeof scoreSummary>;
};
/** The figures of each row of the score sheets, for the given plays. */
function CategoriesDialog({
  plays,
  note,
  close,
}: {
  plays: Play[];
  note: string;
  close: () => void;
}) {
  const { num } = useFormat();
  const { data, loading, error, retry } = useSheets(plays[0].game.id);
  const { categories } = scoring(plays, data ?? new Map());
  const rows: CategoryRow[] = [...categories].map(([id, items]) => ({
    id,
    label: items[0].label,
    plays: items.map((c) => c.play),
    figures: scoreSummary(items),
  }));
  const figure = (
    label: string,
    value: (f: CategoryRow["figures"]) => number | undefined,
  ): Column<CategoryRow> => ({
    label,
    sort: (r) => value(r.figures),
    cell: (r) => num(value(r.figures)),
  });
  const columns: Column<CategoryRow>[] = [
    {
      label: "Category",
      sort: (r) => r.label,
      cell: (r) => r.label,
    },
    figure("Min", (f) => f.lowest?.value),
    figure("Min won", (f) => f.lowestWinning?.value),
    figure("Avg", (f) => f.average),
    figure("Avg won", (f) => f.averageWinning),
    figure("Max lost", (f) => f.highestLosing?.value),
    figure("Max", (f) => f.top?.value),
  ];
  return (
    <Modal title="Scoring categories" close={close} wide>
      <p className="dialog-note">
        {plays[0].game.name} · {note} · {plays.length}{" "}
        {plays.length === 1 ? "play" : "plays"}
      </p>
      {error ? (
        <p role="alert">
          {error}{" "}
          <button className="link" onClick={retry}>
            Retry
          </button>
        </p>
      ) : loading ? (
        <p role="status">Loading score sheets…</p>
      ) : rows.length ? (
        <>
          <DataTable
            name="Scoring categories"
            className="categories"
            columns={columns}
            rows={rows}
            rowKey={(r) => r.id}
          />
          <small>
            Only matched numeric cells count. “Won” and “lost” use the result of
            the player in the play. Category values stay separate from final
            scores.
          </small>
        </>
      ) : (
        <p>No matched numeric categories in these plays.</p>
      )}
    </Modal>
  );
}
