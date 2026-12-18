import { useEffect, useState } from "react";
import { RefreshCw } from "lucide-react";
import {
  validId,
  type CatalogStatus,
  type CatalogRecord,
} from "@/domain/catalog";
import type { Game } from "@/domain/preview";
import {
  dateText,
  normalizeSearch,
  numberText,
  timestamp,
} from "@/domain/workspace";
import { useExplorer, Find, usePage, LinkTo } from "../explorer/shared";
import { Table } from "../analytics/shared";

export function useCatalog() {
  const { revision } = useExplorer();
  const [data, setData] = useState<CatalogStatus>({
    enabled: false,
    records: [],
  });
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [version, setVersion] = useState(0);
  useEffect(() => {
    if (!revision) return;
    const controller = new AbortController();
    setBusy(true);
    setMessage("");
    fetch("/api/bgg?revision=" + revision, {
      cache: "no-store",
      signal: controller.signal,
    })
      .then(async (response) => {
        if (response.status === 409) {
          setMessage("Library changed. Reload to continue.");
          return;
        }
        if (!response.ok) throw Error();
        setData(await response.json());
      })
      .catch(() => {
        if (!controller.signal.aborted)
          setMessage("Catalog unavailable. Using imported metadata.");
      })
      .finally(() => {
        if (!controller.signal.aborted) setBusy(false);
      });
    return () => controller.abort();
  }, [revision, version]);
  async function send(
    method: "PUT" | "POST",
    uuid?: string,
    id?: number | null | "reset",
  ) {
    if (!revision || busy) return;
    setBusy(true);
    try {
      const response = await fetch(
        method === "PUT" ? "/api/bgg" : "/api/bgg/refresh",
        {
          method,
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ revision, uuid, id }),
        },
      );
      if (response.status === 409) {
        setMessage("Library changed. Reload to continue.");
        return;
      }
      if (!response.ok) throw Error();
      if (method === "PUT") {
        setData(await response.json());
        setMessage("Saved the local match.");
      } else setVersion((v) => v + 1);
    } catch {
      setMessage(
        "Couldn’t update the catalog. Check the connection and try again.",
      );
    } finally {
      setBusy(false);
    }
  }
  return { data, message, busy, send, reload: () => setVersion((v) => v + 1) };
}
export type Catalog = ReturnType<typeof useCatalog>;
// Community data from the uploaded BGG rank file, by source game UUID.
export function useCommunity() {
  return communityOf(useCatalog());
}
export function communityOf(catalog: Catalog) {
  return {
    community: new Map(
      catalog.data.records.flatMap((r) =>
        r.community ? [[r.uuid, r.community] as const] : [],
      ),
    ),
    rankFile: catalog.data.rankFile,
  };
}

export function Match({
  game,
  record,
  catalog,
}: {
  game: Game;
  record?: CatalogRecord;
  catalog: Catalog;
}) {
  const { revision, prefs } = useExplorer();
  const id = record ? record.id : game.bggId;
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState("");
  const permitted = revision && game.uuid && record;
  const save = (value: number | null | "reset") => {
    setEditing(false);
    void catalog.send("PUT", game.uuid, value);
  };
  return (
    <tr>
      <th>
        <LinkTo kind="games" item={game} />
        <small>{game.year}</small>
      </th>
      <td data-label="Imported ID">{validId(game.bggId) ? game.bggId : "—"}</td>
      <td data-label="Local match">
        {validId(id) ? id : "Unmatched"}
        {record?.manual && <small>Manual</small>}
      </td>
      <td data-label="Status">
        {record?.state ?? (validId(id) ? "Local only" : "Unmatched")}
        {record?.facts && (
          <details>
            <summary>Community data</summary>
            <p>
              {record.facts.name} · rating {record.facts.rating ?? "—"} · weight{" "}
              {record.facts.weight ?? "—"}
            </p>
            {record.observedAt && (
              <small>Observed {timestamp(record.observedAt, prefs)}</small>
            )}
            {record.ranks?.map((r) => (
              <small key={r.category + r.observedAt}>
                {r.category} #{r.rank} · {timestamp(r.observedAt, prefs)}
              </small>
            ))}
          </details>
        )}
      </td>
      <td data-label="BGG rank">
        {catalog.data.rankFile
          ? record?.community
            ? record.community.rank
              ? "#" + numberText(record.community.rank, prefs)
              : "Not ranked"
            : "Not in file"
          : "—"}
      </td>
      <td>
        {permitted &&
          (!editing ? (
            <button
              type="button"
              className="link"
              onClick={() => {
                setValue(id ? String(id) : "");
                setEditing(true);
              }}
            >
              Edit match
            </button>
          ) : (
            <form
              className="match-editor"
              onSubmit={(e) => {
                e.preventDefault();
                if (validId(Number(value))) save(Number(value));
              }}
            >
              <label>
                BGG game ID
                <input
                  autoFocus
                  type="number"
                  min={1}
                  max={2147483647}
                  step="1"
                  value={value}
                  onChange={(e) => setValue(e.target.value)}
                />
              </label>
              <button
                className="link"
                disabled={catalog.busy || !validId(Number(value))}
              >
                Save
              </button>
              <button type="button" onClick={() => setEditing(false)}>
                Cancel
              </button>
              {validId(id) && (
                <button
                  type="button"
                  className="link"
                  disabled={catalog.busy}
                  onClick={() => save(null)}
                >
                  Unlink
                </button>
              )}
              {record.manual && (
                <button
                  type="button"
                  className="link"
                  disabled={catalog.busy}
                  onClick={() => save("reset")}
                >
                  Restore imported ID
                </button>
              )}
            </form>
          ))}
        {permitted && validId(id) && !editing && (
          <button
            className="icon"
            aria-label={"Refresh " + game.name}
            title={catalog.data.enabled ? "Refresh" : "Live access disabled"}
            disabled={catalog.busy || !catalog.data.enabled}
            onClick={() => catalog.send("POST", game.uuid)}
          >
            <RefreshCw size={15} />
          </button>
        )}
        {!permitted && "—"}
      </td>
    </tr>
  );
}

export function CatalogPanel({
  games,
  catalog,
}: {
  games: Game[];
  catalog: Catalog;
}) {
  const { view, revision, prefs } = useExplorer();
  const { data, busy, message } = catalog;
  const records = new Map(data.records.map((r) => [r.uuid, r]));
  const id = (g: Game) =>
    g.uuid && records.has(g.uuid) ? records.get(g.uuid)?.id : g.bggId;
  const ids = games.map(id).filter(validId);
  const statuses = new Map<string, number>();
  for (const item of data.records)
    statuses.set(item.state, (statuses.get(item.state) ?? 0) + 1);
  const { rows, pager } = usePage(
    games.filter((g) =>
      normalizeSearch([g.name, id(g), g.bggId].join(" ")).includes(
        normalizeSearch(view.query),
      ),
    ),
    15,
  );
  return (
    <article>
      <div className="discovery-heading">
        <h2>BoardGameGeek</h2>
        {revision && (
          <button className="link" disabled={busy} onClick={catalog.reload}>
            Check status
          </button>
        )}
      </div>
      <p>
        {data.enabled
          ? "Only public game IDs are sent to BGG."
          : "Live access is disabled. Community ratings, weight, artwork and rankings are unavailable."}
      </p>
      <p>
        {revision
          ? "Match a game by its public BGG ID after checking the title and year. Corrections stay on this server and follow the game across imports."
          : "Manual matches are available for libraries saved on your server."}
      </p>
      <div className="pick-tags">
        <span>{games.length} titles</span>
        <span>{ids.length} linked</span>
        <span>{new Set(ids).size} distinct IDs</span>
        {data.rankFile && (
          <span>
            Rank data of {dateText(data.rankFile.observedOn, prefs)} ·{" "}
            {data.records.filter((r) => r.community).length} matched
          </span>
        )}
        {[...statuses].map(([state, n]) => (
          <span key={state}>
            {n} {state}
          </span>
        ))}
      </div>
      <div className="toolbar">
        <Find placeholder="Find a game or BGG ID" />
        <button
          className="primary"
          disabled={!data.enabled || busy || !ids.length}
          onClick={() => catalog.send("POST")}
        >
          <RefreshCw size={16} /> Refresh catalog
        </button>
      </div>
      {message && <p role="status">{message}</p>}
      {rows.length ? (
        <Table
          name="BGG matches"
          labels={[
            "Game",
            "Imported ID",
            "Local match",
            "Status",
            "BGG rank",
            "Actions",
          ]}
        >
          {rows.map((game) => (
            <Match
              key={game.id}
              game={game}
              catalog={catalog}
              record={records.get(game.uuid ?? "")}
            />
          ))}
        </Table>
      ) : (
        <p>No matching titles.</p>
      )}
      {pager}
    </article>
  );
}
