import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  X,
  MapPin,
  LibraryBig,
  UsersRound,
  Search,
  ArrowRight,
} from "lucide-react";
import {
  type Catalog,
  type Dimension,
  type Preferences,
  keyFor,
  search,
  dateFormats,
  numberFormats,
  timestamp,
  numberText,
} from "@/domain/workspace";
import type { Player } from "@/domain/preview";

export type EditorProps = {
  prefs: Preferences;
  save: (patch: Partial<Preferences>) => Promise<boolean>;
  saving: boolean;
  close: () => void;
};
export function Modal({
  title,
  children,
  close,
}: {
  title: string;
  children: ReactNode;
  close: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    dialog.querySelector<HTMLElement>("[data-focus]")?.focus();
    return () => dialog.close();
  }, []);
  return (
    <dialog
      ref={ref}
      className="workspace-dialog"
      aria-label={title}
      onCancel={(event) => {
        event.preventDefault();
        close();
      }}
    >
      <div className="heading">
        <h2>{title}</h2>
        <button className="icon" aria-label="Close" onClick={close}>
          <X size={18} />
        </button>
      </div>
      {children}
    </dialog>
  );
}

const kinds = {
  games: ["Game", LibraryBig],
  players: ["Player", UsersRound],
  locations: ["Location", MapPin],
} as const;

export function SearchDialog({
  items,
  choose,
  close,
}: {
  items: Catalog;
  choose: (kind: Dimension, item: Player) => void;
  close: () => void;
}) {
  const [query, setQuery] = useState("");
  const [index, setIndex] = useState(0);
  const results = search(items, query);
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => {
    list.current?.children[index]?.scrollIntoView({ block: "nearest" });
  }, [index, query]);
  return (
    <Modal title="Search library" close={close}>
      <div className="search">
        <Search size={18} />
        <input
          data-focus
          role="combobox"
          aria-controls="matches"
          aria-expanded="true"
          aria-activedescendant={results[index] ? "result-" + index : undefined}
          aria-label="Games, players and locations"
          placeholder="Find a game, player or location"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setIndex(0);
          }}
          onKeyDown={(e) => {
            if (!results.length) return;
            if (e.key === "Enter") {
              const { kind, item } = results[index];
              choose(kind, item);
            }
            if (e.key === "ArrowDown" || e.key === "ArrowUp") {
              e.preventDefault();
              setIndex(
                (index + (e.key === "ArrowDown" ? 1 : -1) + results.length) %
                  results.length,
              );
            }
          }}
        />
      </div>
      <div
        ref={list}
        className="matches"
        id="matches"
        role="listbox"
        aria-label="Matches"
      >
        {results.map(({ kind, item }, i) => {
          const [label, Icon] = kinds[kind];
          return (
            <button
              role="option"
              aria-selected={index === i}
              tabIndex={-1}
              id={"result-" + i}
              key={kind + keyFor(item)}
              onClick={() => choose(kind, item)}
            >
              <Icon size={17} />
              <strong className="truncate">{item.name}</strong>
              <span>{label}</span>
              <ArrowRight size={15} />
            </button>
          );
        })}
      </div>
      {results.length ? (
        <small>↑ ↓ to browse · Enter to open · Esc to close</small>
      ) : (
        <p role="status">No matches. Try a shorter name.</p>
      )}
    </Modal>
  );
}

export function Choice({
  label,
  value,
  options,
  change,
}: {
  label: string;
  value: string;
  options: readonly string[];
  change: (value: string) => void;
}) {
  return (
    <label>
      {label}
      <select value={value} onChange={(e) => change(e.target.value)}>
        {options.map((v) => (
          <option key={v}>{v}</option>
        ))}
      </select>
    </label>
  );
}

export function SettingsDialog({
  prefs,
  save,
  saving,
  close,
  connected,
}: EditorProps & { connected: boolean }) {
  const { favorites, savedFilters, ...current } = prefs;
  const [draft, setDraft] = useState(current);
  const [failed, setFailed] = useState(false);
  const fields = [
    ["theme", "Theme", ["dark", "light"]],
    ["dateFormat", "Date format", dateFormats],
    ["clock", "Time format", ["24h", "12h"]],
    ["weekStart", "First day of week", ["Monday", "Sunday"]],
    ["timeZone", "Time zone", ["UTC", ...Intl.supportedValuesOf("timeZone")]],
    ["numberFormat", "Number format", numberFormats],
    ["currency", "Currency", Intl.supportedValuesOf("currency")],
  ] as const;
  const example = { ...draft, favorites, savedFilters };
  return (
    <Modal title="Settings" close={close}>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          if (await save(draft)) close();
          else setFailed(true);
        }}
      >
        <div className="fields">
          {fields.map(([key, label, options]) => (
            <Choice
              key={key}
              label={label}
              value={draft[key]}
              options={options}
              change={(v) => setDraft({ ...draft, [key]: v })}
            />
          ))}
          <label className="consent">
            <input
              type="checkbox"
              checked={draft.collapsed}
              onChange={(e) =>
                setDraft({ ...draft, collapsed: e.target.checked })
              }
            />
            Compact sidebar
          </label>
        </div>
        <p className="example">
          {timestamp(new Date().toISOString(), example)} ·{" "}
          {numberText(1234.56, example)} {draft.currency}
        </p>
        {(!connected || failed) && (
          <p role="alert">
            Couldn’t save settings. Check the connection and try again.
          </p>
        )}
        <div className="actions">
          <button type="button" onClick={close}>
            Cancel
          </button>
          <button className="primary" disabled={saving}>
            Save settings
          </button>
        </div>
      </form>
    </Modal>
  );
}
