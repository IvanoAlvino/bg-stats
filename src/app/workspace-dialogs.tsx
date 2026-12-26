import { useEffect, useMemo, useRef, useState } from "react";
import { Face } from "./avatar";
import { keepOffline, removeOffline, useOffline } from "./offline";
import { Modal } from "./ui/modal";
import {
  MapPin,
  LibraryBig,
  UsersRound,
  Search,
  ArrowRight,
  ExternalLink,
  RefreshCw,
} from "lucide-react";
import {
  type Catalog,
  type Dimension,
  type Preferences,
  keyFor,
  lookup,
  appThemes,
  numberFormats,
  timestamp,
  dateText,
  numberText,
} from "@/domain/workspace";
import type { Play, Player } from "@/domain/preview";
import { fileDate, type RankStatus } from "@/domain/rankings";
import type { CatalogStatus } from "@/domain/catalog";

export type EditorProps = {
  prefs: Preferences;
  save: (patch: Partial<Preferences>) => Promise<boolean>;
  saving: boolean;
  close: () => void;
};
const kinds = {
  games: ["Game", LibraryBig],
  players: ["Player", UsersRound],
  locations: ["Location", MapPin],
} as const;

export function SearchDialog({
  items,
  plays,
  me,
  prefs,
  choose,
  close,
}: {
  items: Catalog;
  /** Newest first. */
  plays: Play[];
  me?: Player;
  prefs: Preferences;
  choose: (kind: Dimension, item: Player) => void;
  close: () => void;
}) {
  const [query, setQuery] = useState("");
  const [index, setIndex] = useState(0);
  const results = useMemo(
    () => lookup(items, plays, query, me),
    [items, plays, query, me],
  );
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => {
    list.current?.children[index]?.scrollIntoView({ block: "nearest" });
  }, [index, query]);
  return (
    <Modal title="Search library" close={close} className="search-dialog">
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
      {!query.trim() && !!plays.length && (
        <small className="matches-title">Recent</small>
      )}
      <div
        ref={list}
        className="matches"
        id="matches"
        role="listbox"
        aria-label="Matches"
      >
        {results.map(({ kind, item, plays: count, last }, i) => {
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
              {kind === "players" && item.avatar ? (
                <i className="avatar match-face">
                  <Face player={item} />
                </i>
              ) : (
                <Icon size={17} />
              )}
              <span className="match-text">
                <strong className="truncate">{item.name}</strong>
                <small>
                  {count
                    ? numberText(count, prefs) +
                      (count === 1 ? " play" : " plays") +
                      " · last " +
                      dateText(last!, prefs)
                    : "No plays"}
                </small>
              </span>
              <span>{label}</span>
              <ArrowRight size={15} />
            </button>
          );
        })}
      </div>
      {results.length ? (
        <small className="desktop-only">
          ↑ ↓ to browse · Enter to open · Esc to close
        </small>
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
  revision,
}: EditorProps & { connected: boolean; revision?: number }) {
  const { savedFilters, ...current } = prefs;
  const [draft, setDraft] = useState(current);
  const [failed, setFailed] = useState(false);
  const { offline } = useOffline();
  const fields = [
    ["theme", "Theme", appThemes],
    ["clock", "Time format", ["24h", "12h"]],
    ["weekStart", "First day of week", ["Monday", "Sunday"]],
    ["timeZone", "Time zone", ["UTC", ...Intl.supportedValuesOf("timeZone")]],
    ["numberFormat", "Number format", numberFormats],
    ["currency", "Currency", Intl.supportedValuesOf("currency")],
  ] as const;
  const example = { ...draft, savedFilters };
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
          <label className="consent desktop-only">
            <input
              type="checkbox"
              checked={draft.collapsed}
              onChange={(e) =>
                setDraft({ ...draft, collapsed: e.target.checked })
              }
            />
            Compact sidebar
          </label>
          <div className="field-wide">
            <label className="consent">
              <input
                type="checkbox"
                checked={draft.covers}
                onChange={(e) =>
                  setDraft({ ...draft, covers: e.target.checked })
                }
              />
              Show BGG cover images
            </label>
            <small>
              Covers use the image links in your backup. Your browser loads them
              from BoardGameGeek’s image server, so BoardGameGeek receives your
              IP address. Turn this off to keep every request on this server.
            </small>
          </div>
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
      <OfflineCopy />
      {connected && !offline && <RankUpload prefs={prefs} />}
      {connected && !offline && revision && (
        <CatalogRefresh prefs={prefs} revision={revision} />
      )}
    </Modal>
  );
}

// Settings › Offline data. Each device has its own copy and its own choice.
function OfflineCopy() {
  const { available, wanted } = useOffline();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  if (!available) return null;
  async function change() {
    setBusy(true);
    setFailed(false);
    try {
      await (wanted ? removeOffline() : keepOffline());
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="rank-upload">
      <h3>Offline data</h3>
      <p>
        {wanted
          ? "This device keeps a copy of your library, so that you can read it without a connection. If you remove the copy, your library on the server does not change."
          : "This device keeps no copy. The app needs a connection."}
      </p>
      <div className="toolbar">
        <button type="button" disabled={busy} onClick={() => void change()}>
          {wanted ? "Remove offline data" : "Keep offline data"}
        </button>
      </div>
      {failed && <p role="alert">This did not work. Try again.</p>}
    </section>
  );
}

// Settings › BoardGameGeek data. The user downloads the rank file from BGG
// (sign-in required) and uploads it here; the app never contacts BGG.
function RankUpload({ prefs }: { prefs: Preferences }) {
  const [status, setStatus] = useState<RankStatus>();
  const [file, setFile] = useState<File>();
  const [day, setDay] = useState(new Date().toISOString().slice(0, 10));
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  useEffect(() => {
    fetch("/api/bgg/ranks", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then(setStatus, () => setStatus(null));
  }, []);
  const named = file && fileDate(file.name);
  async function upload() {
    if (!file) return;
    setBusy(true);
    setMessage("");
    try {
      const res = await fetch("/api/bgg/ranks", {
        method: "POST",
        headers: {
          "Content-Type": /\.zip$/i.test(file.name)
            ? "application/zip"
            : "text/csv",
          "X-File-Name": file.name.replace(/[^\x20-\x7e]/g, "_"),
          ...(named ? {} : { "X-Data-Date": day }),
        },
        body: file,
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        setMessage(body.error ?? "Upload failed.");
        return;
      }
      setStatus(body);
      setFile(undefined);
      setMessage(
        "Saved " +
          numberText(body.rows, prefs) +
          (body.rows === 1 ? " game, " : " games, ") +
          numberText(body.matched, prefs) +
          " in your library. Reload the page to see the new data.",
      );
    } catch {
      setMessage("Upload failed. Check the connection and try again.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="rank-upload">
      <h3>BoardGameGeek data</h3>
      <p>
        Ranks and ratings come from BGG’s daily data file. A newer file replaces
        the current data. Each upload also adds a point to the rank history of
        your games.
      </p>
      <small>
        {status
          ? "Current data: " +
            dateText(status.observedOn, prefs) +
            " · " +
            numberText(status.rows, prefs) +
            (status.rows === 1 ? " game" : " games") +
            " · uploaded " +
            timestamp(status.uploadedAt, prefs)
          : status === null
            ? "No BGG data uploaded yet."
            : "Checking…"}
      </small>
      <ol className="rank-steps">
        <li>
          <span>Sign in on BGG and download the file.</span>
          <a
            className="rank-source"
            href="https://boardgamegeek.com/data_dumps/bg_ranks"
            target="_blank"
            rel="noreferrer noopener"
          >
            Open BGG data dumps <ExternalLink size={14} aria-hidden />
          </a>
        </li>
        <li>
          <span>Upload the file as it is (ZIP or CSV).</span>
          <div className="toolbar">
            <input
              type="file"
              aria-label="BGG rank file"
              accept=".zip,.csv,application/zip,text/csv"
              onChange={(e) => {
                setFile(e.target.files?.[0]);
                setMessage("");
              }}
            />
            {file && !named && (
              <label>
                Date of the data{" "}
                <input
                  type="date"
                  value={day}
                  onChange={(e) => setDay(e.target.value)}
                />
              </label>
            )}
            <button
              type="button"
              className="primary"
              disabled={!file || busy}
              onClick={upload}
            >
              {busy ? "Uploading…" : "Upload"}
            </button>
          </div>
        </li>
      </ol>
      {message && <p role="status">{message}</p>}
    </section>
  );
}

// Settings › BoardGameGeek catalog. Gets community data for all matched
// games again. Single matches are edited on the game page.
function CatalogRefresh({
  prefs,
  revision,
}: {
  prefs: Preferences;
  revision: number;
}) {
  const [status, setStatus] = useState<CatalogStatus | null>();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [version, setVersion] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/bgg?revision=" + revision, {
      cache: "no-store",
      signal: controller.signal,
    })
      .then((r) => (r.ok ? r.json() : null))
      .then(setStatus, () => {
        if (!controller.signal.aborted) setStatus(null);
      });
    return () => controller.abort();
  }, [revision, version]);
  const states = new Map<string, number>();
  for (const r of status?.records ?? [])
    states.set(r.state, (states.get(r.state) ?? 0) + 1);
  async function refresh() {
    setBusy(true);
    setMessage("");
    try {
      const res = await fetch("/api/bgg/refresh", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ revision }),
      });
      if (res.status === 409)
        setMessage("Library changed. Reload to continue.");
      else if (!res.ok) throw Error();
      else {
        setMessage("Catalog refresh started.");
        setVersion((v) => v + 1);
      }
    } catch {
      setMessage(
        "Couldn’t update the catalog. Check the connection and try again.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="rank-upload">
      <h3>BoardGameGeek catalog</h3>
      <p>
        {status?.enabled
          ? "Gets ratings, complexity, mechanics, descriptions and player count advice for all matched games, and for the BGG hot list and the top ranked games of the rank file that are not in your library. Only public game IDs are sent to BGG."
          : "Live access is disabled. Set BGG_ENABLED and BGG_API_TOKEN on the server to get complexity, mechanics and descriptions."}{" "}
        {status?.enabled && (
          <a
            className="link"
            href="https://boardgamegeek.com"
            target="_blank"
            rel="noopener noreferrer"
          >
            Data from BoardGameGeek
          </a>
        )}
      </p>
      <small>
        {status
          ? [
              numberText(status.records.length, prefs) + " matched",
              ...[...states].map(
                ([state, n]) => numberText(n, prefs) + " " + state,
              ),
            ].join(" · ")
          : status === null
            ? "Catalog unavailable."
            : "Checking…"}
      </small>
      <div className="toolbar">
        <button
          type="button"
          className="primary"
          disabled={!status?.enabled || busy || !status.records.length}
          onClick={refresh}
        >
          <RefreshCw size={16} /> {busy ? "Refreshing…" : "Refresh catalog"}
        </button>
      </div>
      {message && <p role="status">{message}</p>}
    </section>
  );
}
