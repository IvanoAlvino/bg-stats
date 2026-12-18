import { useState, useMemo } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Plus,
  Medal,
  Trophy,
  Pencil,
  Trash2,
  Target,
  Check,
} from "lucide-react";
import { chips, catalog, dateText, numberText } from "@/domain/workspace";
import {
  template,
  progress,
  pastPeriods,
  type Goal,
  type Progress,
} from "@/domain/goals";
import { shiftDay } from "@/domain/analytics";
import { achievements } from "@/domain/achievements";
import { useExplorer, Switch, Select } from "../explorer/shared";
import { Evidence } from "../analytics/shared";
import { Art } from "../art";
import { Modal } from "../workspace-dialogs";
import { Builder, newId } from "./editor";
import "./style.css";

function units(r: Progress, amount = r.target) {
  const name = r.grid ? "plays" : r.goal.kind.toLowerCase();
  return amount === 1 ? name.slice(0, -1) : name;
}
function Ring({ value }: { value: number }) {
  return (
    <div
      className="goal-ring"
      style={{
        background:
          "conic-gradient(var(--fill) " + value + "%,var(--border) 0)",
      }}
    >
      <strong>{value}%</strong>
    </div>
  );
}
function Grid({ result: r }: { result: Progress }) {
  const { open } = useExplorer();
  const per = r.goal.perGame;
  return (
    <article>
      <div className="goal-row">
        <h2>
          {r.goal.kind} · {r.goal.amount} × {per}
        </h2>
        <small>
          {r.cells.filter((c) => c.plays.length === per).length} of{" "}
          {r.goal.amount} {r.goal.amount === 1 ? "game" : "games"} complete
        </small>
      </div>
      <p>
        {r.goal.kind === "Dynamic grid"
          ? "The games with the most credited plays fill the grid. Ties use game IDs."
          : "Your chosen games stay in the same rows."}{" "}
        Each game earns up to {per} {per === 1 ? "play" : "plays"}.
      </p>
      <div className="goal-cells">
        {Array.from({ length: r.goal.amount }, (_, i) => {
          const cell = r.cells[i],
            game = cell?.game,
            count = cell?.plays.length ?? 0;
          return (
            <div key={cell?.key ?? i} className="goal-cell">
              {game ? (
                <button onClick={() => open({ kind: "games", item: game })}>
                  <Art game={game} />
                  <span>{game.name}</span>
                </button>
              ) : (
                <small>
                  {cell ? "Missing game · " + cell.key : "Open slot " + (i + 1)}
                </small>
              )}
              <div className="goal-dots" aria-hidden="true">
                {Array.from({ length: Math.min(per, 20) }, (_, k) => (
                  <i
                    key={k}
                    className={
                      count / per >= (k + 1) / Math.min(per, 20) ? "earned" : ""
                    }
                  />
                ))}
              </div>
              <span>
                {count ? (
                  <Evidence
                    rows={cell.plays}
                    full
                    title={game?.name + " · Credited plays"}
                  >
                    {count} / {per}
                  </Evidence>
                ) : (
                  "0 / " + per
                )}
                {count === per && <Check size={14} />}
              </span>
            </div>
          );
        })}
      </div>
    </article>
  );
}
function Challenge({ current, edit }: { current: Progress; edit: () => void }) {
  const { goals, view, update, prefs, library } = useExplorer();
  const { goal: g } = current;
  const [removing, remove] = useState(false);
  const [error, setError] = useState("");
  const { ordered, asOf } = goals;
  const r = view.goalDate
    ? progress(g, ordered, library.games ?? [], asOf, view.goalDate)
    : current;
  const history = useMemo(
    () => pastPeriods(g, ordered, library.games ?? [], asOf),
    [g, ordered, library, asOf],
  );
  const date = (day: string) => dateText(day, prefs);
  const jump = (goalDate?: string) => {
    update({ goalDate });
    document.querySelector(".goal-focus")?.scrollIntoView({ block: "nearest" });
  };
  const conditions = chips(
    { ...g.filters, games: g.kind === "Fixed grid" ? [] : g.filters.games },
    catalog(library),
    prefs,
  );
  const completed = r.status === "Complete";
  return (
    <>
      <article className="goal-focus">
        <div className="goal-row">
          <div className="goal-inline">
            <span className={"goal-status" + (completed ? " done" : "")}>
              {r.status}
            </span>
            <small>
              {g.repeat} · {g.kind}
            </small>
          </div>
          <div className="goal-inline">
            <button className="link" onClick={edit}>
              <Pencil /> Edit challenge
            </button>
            <button
              aria-label="Delete challenge"
              title="Delete challenge"
              className="icon"
              onClick={() => remove(true)}
            >
              <Trash2 />
            </button>
          </div>
        </div>
        <div className="goal-summary">
          <Ring value={r.percent} />
          <div>
            <h2>{g.name}</h2>
            <div className="goal-inline">
              {g.repeat !== "Once" && (
                <button
                  aria-label="Previous period"
                  disabled={r.start <= g.start}
                  onClick={() => jump(shiftDay(r.start, -1))}
                >
                  <ChevronLeft size={17} />
                </button>
              )}
              <small>
                {date(r.start)} – {date(r.end)}
              </small>
              {g.repeat !== "Once" && (
                <button
                  aria-label="Next period"
                  disabled={r.start >= current.start}
                  onClick={() => jump(shiftDay(r.end, 1))}
                >
                  <ChevronRight size={17} />
                </button>
              )}
              {r.start !== current.start && (
                <button className="link" onClick={() => jump()}>
                  Current period
                </button>
              )}
            </div>
            <div className="goal-total" aria-live="polite">
              {numberText(r.count, prefs)} / {numberText(r.target, prefs)}{" "}
              {units(r)}
            </div>
            {!!r.evidence.length && (
              <Evidence
                title={g.name + " · Credited plays"}
                rows={r.evidence}
                full
              >
                View credited plays
              </Evidence>
            )}
          </div>
        </div>
        {conditions.length > 0 && (
          <p>{conditions.map((c) => c.label).join(" · ")}</p>
        )}
        <div className="goal-stats">
          <div>
            <small>Remaining</small>
            <strong>
              {numberText(r.remaining, prefs)} {units(r, r.remaining)}
            </strong>
          </div>
          <div>
            <small>Expected by now</small>
            <strong>
              {numberText(Math.ceil(r.expected), prefs)}{" "}
              {units(r, Math.ceil(r.expected))}
            </strong>
          </div>
          {r.weekly !== undefined && (
            <>
              <div>
                {r.end === asOf ? (
                  <>
                    <small>Deadline</small>
                    <strong>Today</strong>
                  </>
                ) : (
                  <>
                    <small>Needed per week</small>
                    <strong>
                      {numberText(Math.ceil(r.weekly * 10) / 10, prefs)}
                    </strong>
                  </>
                )}
              </div>
              <div>
                <small>Projected finish</small>
                <strong>
                  {r.forecast
                    ? date(r.forecast)
                    : r.count
                      ? "Out of range"
                      : "No pace yet"}
                </strong>
                {r.forecast && r.forecast > r.end && (
                  <small>After deadline</small>
                )}
              </div>
            </>
          )}
        </div>
      </article>
      {r.grid && <Grid result={r} />}
      {g.repeat !== "Once" && (
        <article>
          <h2>Challenge history</h2>
          <p>
            Past periods with eligible plays. Use the date arrows above to visit
            empty periods too.
          </p>
          {!history.length && <small>No earlier activity.</small>}
          {history.map((h) => (
            <button
              key={h.start}
              className="goal-history"
              onClick={() => jump(h.start)}
            >
              <span>
                {date(h.start)} – {date(h.end)}
              </span>
              <strong>
                {h.count} / {h.target}
              </strong>
              <ChevronRight size={15} />
            </button>
          ))}
        </article>
      )}
      {removing && (
        <Modal title="Delete challenge?" close={() => remove(false)}>
          <p>
            Remove “{g.name}” and its progress history? All play records will
            stay in your library.
          </p>
          {error && <p role="alert">{error}</p>}
          <div className="actions">
            <button disabled={goals.busy} onClick={() => remove(false)}>
              Cancel
            </button>
            <button
              className="primary"
              disabled={goals.busy}
              onClick={async () => {
                const message = await goals.commit(
                  goals.state!.definitions.filter((v) => v.id !== g.id),
                );
                if (message) setError(message);
                else {
                  remove(false);
                  update({ goalId: undefined, goalDate: undefined });
                }
              }}
            >
              Confirm deletion
            </button>
          </div>
        </Modal>
      )}
    </>
  );
}
function Awards() {
  const { goals, prefs, library } = useExplorer();
  const [category, setCategory] = useState("All categories");
  const { ordered, asOf } = goals;
  const badges = useMemo(
    () =>
      achievements(
        ordered.filter((p) => p.date <= asOf),
        library.me,
        prefs.timeZone,
      ),
    [ordered, asOf, library.me, prefs.timeZone],
  );
  const shown = badges.filter(
    (b) => category === "All categories" || b.category === category,
  );
  const count = shown.reduce(
    (n, b) => n + b.levels.filter((l) => l.unlock).length,
    0,
  );
  return (
    <>
      <article className="goal-row">
        <div>
          <h2>
            {count} of {shown.length * 3} tiers unlocked
          </h2>
          <p>
            Based on all active plays through {dateText(asOf, prefs)}. Personal
            awards follow your player profile.
          </p>
        </div>
        <Select
          name="Achievement category"
          value={category}
          choices={[
            "All categories",
            ...new Set(badges.map((b) => b.category)),
          ]}
          set={setCategory}
        />
      </article>
      <div className="goal-awards">
        {shown.map((b) => {
          const next = b.levels.find((l) => !l.unlock);
          return (
            <article key={b.name}>
              <div className="goal-inline">
                <span className="goal-medal">
                  <Trophy size={21} />
                </span>
                <div>
                  <small>{b.category}</small>
                  <h2>{b.name}</h2>
                </div>
              </div>
              <p>
                {b.description} · <strong>{numberText(b.total, prefs)}</strong>
              </p>
              <div className="goal-track">
                <i
                  style={{
                    width: next ? (b.total * 100) / next.target + "%" : "100%",
                  }}
                />
              </div>
              <small>
                {next
                  ? numberText(next.target - b.total, prefs) +
                    " to " +
                    next.tier
                  : "All tiers unlocked"}
              </small>
              {b.levels.map((l) => (
                <div key={l.tier} className="goal-tier">
                  <span data-tier={l.unlock ? l.tier : undefined}>
                    <Medal size={17} />
                    {l.tier} · {numberText(l.target, prefs)}
                  </span>
                  {l.unlock ? (
                    <Evidence
                      title={b.name + " · " + l.tier}
                      full
                      rows={b.evidence.slice(0, l.unlock.size)}
                    >
                      {dateText(l.unlock.date, prefs)}
                    </Evidence>
                  ) : (
                    <small>Locked</small>
                  )}
                </div>
              ))}
            </article>
          );
        })}
      </div>
    </>
  );
}

export default function Goals() {
  const { goals, view, update, revision } = useExplorer();
  const [draft, setDraft] = useState<Goal>();
  const current =
    goals.current.find((r) => r.goal.id === view.goalId) ?? goals.current[0];
  const challenges = view.section === "Challenges";
  return (
    <div className="detail-stack goals">
      <div className="goal-row">
        <Switch
          name="Goals view"
          options={["Challenges", "Achievements"]}
          selected={view.section}
          set={(section) => update({ section })}
        />
        {challenges && goals.state && (
          <button
            className="primary"
            disabled={goals.busy || goals.current.length >= 60}
            onClick={() => setDraft(template(newId(), goals.asOf))}
          >
            <Plus size={16} /> New challenge
          </button>
        )}
      </div>
      {!challenges ? (
        <Awards />
      ) : !goals.state ? (
        <article role="alert">
          Challenges unavailable. Check your connection and reload.
        </article>
      ) : (
        <>
          <div className="goal-row">
            {current && (
              <select
                aria-label="Choose challenge"
                value={current.goal.id}
                onChange={(e) =>
                  update({ goalId: e.target.value, goalDate: undefined })
                }
              >
                {goals.current.map((r) => (
                  <option key={r.goal.id} value={r.goal.id}>
                    {r.goal.name}
                  </option>
                ))}
              </select>
            )}
            <small>
              {!revision ? "Temporary changes · " : ""}Challenges use their own
              dates and conditions.
              {goals.current.length === 60 &&
                " Limit of 60 challenges reached."}
            </small>
          </div>
          {current ? (
            <Challenge
              key={current.goal.id}
              current={current}
              edit={() => setDraft(current.goal)}
            />
          ) : (
            <article className="goal-empty">
              <Target size={44} />
              <h2>What would you like to play?</h2>
              <p>
                Try a 10 × 10 grid, set a playtime target or plan a monthly game
                night. Earlier plays count automatically.
              </p>
            </article>
          )}
          {draft && (
            <Builder initial={draft} close={() => setDraft(undefined)} />
          )}
        </>
      )}
    </div>
  );
}
