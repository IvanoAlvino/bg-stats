import { effectiveFilters } from "@/domain/layout";
import { useId, useState } from "react";
import { X } from "lucide-react";
import { type Play } from "@/domain/preview";
import {
  type Catalog,
  type Filters,
  dimensions,
  filtersSchema,
  emptyFilters,
  keyFor,
  periods,
  dateBounds,
  matchesPlay,
  numberText,
} from "@/domain/workspace";
import { Choice, type EditorProps } from "./workspace-dialogs";
import { Modal } from "./ui/modal";

const labels = { games: "Games", players: "Players", locations: "Locations" };
export function periodOptions(years: string[], selected: string) {
  const yearsToShow =
    /^\d{4}$/.test(selected) && !years.includes(selected)
      ? [selected, ...years]
      : years;
  return [periods[0], ...yearsToShow, ...periods.slice(1)];
}

type Props = EditorProps & {
  items: Catalog;
  initial: Filters;
  years: string[];
  today: string;
  plays: Play[];
  scope: "sample" | "saved" | "local";
  widget?: Filters;
  apply: (f: Filters) => void;
};

export function FilterDialog({
  prefs,
  save,
  saving,
  close,
  items,
  initial,
  years,
  today,
  plays,
  scope,
  apply,
  widget,
}: Props) {
  const [draft, setDraft] = useState(initial);
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const [presets, setPresets] = useState(prefs.savedFilters);
  const sample = scope === "sample";
  const available = presets.filter((p) => p.sample === sample);
  function change(patch: Partial<Filters>) {
    setDraft({ ...draft, ...patch });
    setError("");
  }
  const parsed = filtersSchema.safeParse(draft);
  const effective = widget ? effectiveFilters(widget, draft) : draft;
  const bounds = parsed.success
    ? dateBounds(effective, today, prefs.weekStart)
    : null;
  const count = bounds
    ? plays.filter((p) => matchesPlay(p, effective, bounds)).length
    : 0;

  async function submit() {
    if (!parsed.success) return;
    const title = name.trim();
    let savedFilters = presets;
    if (title && scope !== "local") {
      if (available.some((p) => p.name.toLowerCase() === title.toLowerCase()))
        return setError(
          "Choose a different name or remove the existing preset.",
        );
      if (available.length >= 30)
        return setError("Remove a preset to save another.");
      savedFilters = [
        ...presets,
        { sample, name: title, filters: parsed.data },
      ];
    }
    if (
      scope !== "local" &&
      savedFilters !== prefs.savedFilters &&
      !(await save({ savedFilters }))
    )
      return setError(
        "Couldn’t save presets. Check the connection or reduce the number of selections.",
      );
    apply(parsed.data);
    close();
  }

  return (
    <Modal title={widget ? "Widget filters" : "Filters"} close={close}>
      {widget && (
        <p>
          Set only the filters to pin. Empty fields and All time follow the
          dashboard.
        </p>
      )}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        {scope !== "local" && available.length > 0 && (
          <div className="chips presets">
            <small>Saved</small>
            {available.map((p) => (
              <span key={p.name}>
                <button
                  type="button"
                  onClick={() => {
                    change(p.filters);
                    setName("");
                  }}
                >
                  {p.name}
                </button>
                {!widget && (
                  <button
                    type="button"
                    title={"Remove " + p.name}
                    onClick={() => setPresets(presets.filter((v) => v !== p))}
                  >
                    <X size={14} />
                  </button>
                )}
              </span>
            ))}
          </div>
        )}
        <div className="fields">
          <Choice
            label="Period"
            value={draft.period}
            options={periodOptions(years, draft.period)}
            change={(period) => change({ period })}
          />
          <Conditions draft={draft} change={change} items={items} />
        </div>
        {widget ? null : scope !== "local" ? (
          <label className="block mt-4">
            Save as preset <small>· optional</small>
            <input
              placeholder="Preset name"
              maxLength={50}
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                setError("");
              }}
            />
          </label>
        ) : (
          <p>Filters stay in this browser preview.</p>
        )}
        {(!parsed.success || error) && (
          <p role="alert">{error || parsed.error?.issues[0].message}</p>
        )}
        <div className="actions">
          <button
            type="button"
            className="link"
            onClick={() => {
              change(emptyFilters());
              setName("");
            }}
          >
            Reset
          </button>
          <small aria-live="polite">
            {numberText(count, prefs)} {count === 1 ? "play" : "plays"}
          </small>
          <button type="button" onClick={close}>
            Cancel
          </button>
          <button className="primary" disabled={saving || !parsed.success}>
            {widget ? "Pin filters" : "Apply filters"}
          </button>
        </div>
      </form>
    </Modal>
  );
}

// A field with a list of suggestions: typed letters find the item, and a
// selected or fully typed name adds it to the filter.
function Add({
  kind,
  choices,
  placeholder,
  disabled,
  add,
}: {
  kind: string;
  choices: { key: string; name: string }[];
  placeholder: string;
  disabled: boolean;
  add: (key: string) => void;
}) {
  const [text, setText] = useState("");
  const id = useId();
  const find = (name: string) =>
    choices.find((c) => c.name.toLowerCase() === name.trim().toLowerCase());
  return (
    <>
      <input
        type="text"
        autoComplete="off"
        list={id}
        value={text}
        placeholder={placeholder}
        disabled={disabled}
        data-kind={kind}
        onChange={(e) => {
          const item = find(e.target.value);
          if (item) {
            add(item.key);
            setText("");
          } else setText(e.target.value);
        }}
        onKeyDown={(e) => {
          // Enter must not send the form of the dialog.
          if (e.key === "Enter") e.preventDefault();
        }}
      />
      <datalist id={id}>
        {choices.map((c) => (
          <option key={c.key} value={c.name} />
        ))}
      </datalist>
    </>
  );
}
export function Conditions({
  draft,
  change,
  items,
  hideGames = false,
}: {
  draft: Filters;
  change: (patch: Partial<Filters>) => void;
  items: Catalog;
  hideGames?: boolean;
}) {
  return (
    <>
      <Choice
        label="Play mode"
        value={draft.mode}
        options={["Any", "Cooperative", "Competitive", "Teams", "Solo"]}
        change={(mode) => change({ mode: mode as Filters["mode"] })}
      />
      {draft.period === "Custom" &&
        (["start", "end"] as const).map((k) => (
          <label key={k}>
            {k === "start" ? "From" : "Through"}
            <input
              type="date"
              required
              value={draft[k]}
              onChange={(e) => change({ [k]: e.target.value })}
            />
          </label>
        ))}
      {dimensions
        .filter((k) => !hideGames || k !== "games")
        .map((kind) => {
          const selected = draft[kind];
          const choices = items[kind];
          return (
            <div key={kind}>
              <label>
                {labels[kind]}
                <Add
                  kind={kind}
                  choices={choices
                    .map((item) => ({ key: keyFor(item), name: item.name }))
                    .filter((item) => !selected.includes(item.key))}
                  placeholder={
                    !choices.length
                      ? "None recorded"
                      : selected.length
                        ? "Add another…"
                        : "Any · type to find"
                  }
                  disabled={!choices.length || selected.length >= 100}
                  add={(key) => change({ [kind]: [...selected, key] })}
                />
              </label>
              {!!selected.length && (
                <div className="chips">
                  {selected.map((id) => (
                    <button
                      type="button"
                      key={id}
                      onClick={() =>
                        change({ [kind]: selected.filter((v) => v !== id) })
                      }
                    >
                      {choices.find((v) => keyFor(v) === id)?.name ??
                        "Missing record"}
                      <X size={14} />
                    </button>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      <Choice
        label="Match selected players"
        value={draft.match}
        options={["Any", "All", "Exact"]}
        change={(match) => change({ match: match as Filters["match"] })}
      />
      {(
        [
          ["Player count", "minPlayers", "maxPlayers"],
          ["Duration (minutes)", "minMinutes", "maxMinutes"],
        ] as const
      ).map(([label, from, to]) => (
        <fieldset key={label}>
          <legend>{label}</legend>
          <div className="flex gap-2">
            {[from, to].map((k) => (
              <input
                key={k}
                type="number"
                min={1}
                max={1000000}
                aria-label={label + (k === from ? " minimum" : " maximum")}
                placeholder={k === from ? "Min" : "Max"}
                value={draft[k] ?? ""}
                onChange={(e) =>
                  change({
                    [k]: e.target.value ? Number(e.target.value) : null,
                  })
                }
              />
            ))}
          </div>
        </fieldset>
      ))}
    </>
  );
}
