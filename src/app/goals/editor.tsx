import { useMemo, useState } from "react";
import { X, SlidersHorizontal } from "lucide-react";
import { catalog, chips, keyFor, normalizeSearch } from "@/domain/workspace";
import {
  goalSchema,
  goalKinds,
  isGrid,
  repeats,
  periodFor,
  type Goal,
} from "@/domain/goals";
import { Modal } from "../workspace-dialogs";
import { Conditions } from "../filter-dialog";
import { useExplorer } from "../explorer/shared";

// Home servers can run over plain LAN HTTP where randomUUID is unavailable.
export function newId() {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 15) | 64;
  bytes[8] = (bytes[8] & 63) | 128;
  return Array.from(
    bytes,
    (n, i) =>
      ([4, 6, 8, 10].includes(i) ? "-" : "") + n.toString(16).padStart(2, "0"),
  ).join("");
}
export function Builder({
  initial,
  close,
}: {
  initial: Goal;
  close: () => void;
}) {
  const { goals, update, library } = useExplorer();
  const items = useMemo(() => catalog(library), [library]);
  const list = goals.state!.definitions;
  const editing = list.some((g) => g.id === initial.id);
  const [draft, setDraft] = useState(initial);
  const [query, search] = useState("");
  const [error, setError] = useState("");
  const change = (patch: Partial<Goal>) => {
    setDraft({ ...draft, ...patch });
    setError("");
  };
  const filters = draft.filters;
  const changeFilter = (patch: Partial<Goal["filters"]>) =>
    change({ filters: { ...filters, ...patch } });
  const grid = isGrid(draft.kind);
  const fixed = draft.kind === "Fixed grid";
  const games = filters.games;
  const selected = new Set(games);
  const options = items.games.filter(
    (g) =>
      !selected.has(keyFor(g)) &&
      normalizeSearch(g.name).includes(normalizeSearch(query)),
  );
  const conditionCount = chips({ ...filters, games: [] }, items).length;
  async function submit() {
    const parsed = goalSchema.safeParse(draft);
    if (!parsed.success) {
      setError(parsed.error.issues[0].message);
      return;
    }
    const message = await goals.commit(
      editing
        ? list.map((g) => (g.id === draft.id ? parsed.data : g))
        : [parsed.data, ...list],
    );
    if (message) {
      setError(message);
      return;
    }
    update({ goalId: draft.id, goalDate: undefined, query: "" });
    close();
  }
  return (
    <Modal
      title={editing ? "Edit challenge" : "New challenge"}
      close={() => {
        if (!goals.busy) close();
      }}
    >
      <form
        className="goal-form"
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <label>
          Challenge name
          <input
            data-focus
            required
            maxLength={80}
            value={draft.name}
            placeholder="My weekend challenge"
            onChange={(e) => change({ name: e.target.value })}
          />
        </label>
        <div className="fields">
          <label>
            Challenge type
            <select
              value={draft.kind}
              onChange={(e) =>
                change({
                  kind: e.target.value as Goal["kind"],
                  perGame: draft.perGame || 10,
                })
              }
            >
              {goalKinds.map((k) => (
                <option key={k}>{k}</option>
              ))}
            </select>
          </label>
          <label>
            Repeat
            <select
              value={draft.repeat}
              onChange={(e) => {
                const repeat = e.target.value as Goal["repeat"];
                change({
                  repeat,
                  end:
                    repeat === "Once"
                      ? draft.start
                        ? periodFor(draft, draft.start).end
                        : goals.asOf
                      : null,
                });
              }}
            >
              {repeats.map((k) => (
                <option key={k}>{k}</option>
              ))}
            </select>
          </label>
          <label>
            {grid ? "Number of games" : "Target"}
            <input
              required
              type="number"
              min={1}
              max={grid ? 100 : 1000000}
              value={draft.amount || ""}
              onChange={(e) => change({ amount: Number(e.target.value) })}
            />
          </label>
          {grid && (
            <label>
              Plays per game
              <input
                required
                type="number"
                min={1}
                max={100}
                value={draft.perGame || ""}
                onChange={(e) => change({ perGame: Number(e.target.value) })}
              />
            </label>
          )}
          <label>
            Starts
            <input
              required
              type="date"
              min="0001-01-01"
              max="9999-12-31"
              value={draft.start}
              onChange={(e) => change({ start: e.target.value })}
            />
          </label>
          {draft.repeat === "Once" && (
            <label>
              Ends
              <input
                required
                type="date"
                min={draft.start}
                max="9999-12-31"
                value={draft.end ?? ""}
                onChange={(e) => change({ end: e.target.value })}
              />
            </label>
          )}
        </div>
        <small>
          {grid
            ? draft.amount +
              " × " +
              draft.perGame +
              " = " +
              draft.amount * draft.perGame +
              " credited plays. "
            : ""}
          {draft.repeat !== "Once" &&
            "The first period starts on your chosen date. Progress resets every calendar " +
              (draft.repeat === "Monthly" ? "month." : "year.")}
        </small>
        <details open={fixed || !!games.length || undefined}>
          <summary>
            {fixed
              ? "Choose games · " + games.length + " / " + draft.amount
              : "Eligible games · " + (games.length || "All")}
          </summary>
          <small>
            {fixed
              ? "Each chosen game has its own row."
              : "Leave empty to count all primary games."}
          </small>
          <div className="chips">
            {games.map((id) => (
              <button
                type="button"
                key={id}
                onClick={() =>
                  changeFilter({ games: games.filter((v) => v !== id) })
                }
              >
                {items.games.find((g) => keyFor(g) === id)?.name ??
                  "Missing game"}
                <X size={14} />
              </button>
            ))}
          </div>
          <input
            type="search"
            aria-label="Find a game"
            placeholder="Find a game"
            value={query}
            onChange={(e) => search(e.target.value)}
          />
          <select
            aria-label="Add game"
            value=""
            disabled={
              games.length >= 100 || (fixed && games.length >= draft.amount)
            }
            onChange={(e) => {
              if (e.target.value) {
                changeFilter({ games: [...games, e.target.value] });
                search("");
              }
            }}
          >
            <option value="">
              {options.length ? "Add a game…" : "No matching games"}
            </option>
            {options.map((g) => (
              <option key={keyFor(g)} value={keyFor(g)}>
                {g.name}
              </option>
            ))}
          </select>
        </details>
        <details>
          <summary>
            <SlidersHorizontal size={15} /> Play conditions
            {conditionCount ? " · " + conditionCount : ""}
          </summary>
          <div className="fields">
            <Conditions
              draft={filters}
              items={items}
              change={changeFilter}
              hideGames
            />
          </div>
        </details>
        {editing && (
          <small>Editing changes the rules for past periods too.</small>
        )}
        {error && <p role="alert">{error}</p>}
        <div className="actions">
          <button type="button" disabled={goals.busy} onClick={close}>
            Cancel
          </button>
          <button className="primary" disabled={goals.busy}>
            Save challenge
          </button>
        </div>
      </form>
    </Modal>
  );
}
