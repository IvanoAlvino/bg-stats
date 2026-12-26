import { useEffect, useRef, useState } from "react";
import {
  Grid2X2,
  List,
  Table2,
  Settings2,
  SlidersHorizontal,
  X,
} from "lucide-react";
import { Art } from "../art";
import { useCommunity } from "../discover/catalog";
import { useCollection } from "../collection/navigation";
import type { Game, Play } from "@/domain/preview";
import { libraryTabs, gameHistory, inTab } from "@/domain/explorer";
import { rating } from "@/domain/game";
import { usageIds, usages, type Usage } from "@/domain/collection";
import {
  dateText,
  keyFor,
  normalizeSearch,
  numberText,
} from "@/domain/workspace";
import {
  Find,
  LinkTo,
  NoRows,
  useExplorer,
  usePage,
} from "./shared";
import type { View } from "../use-navigation";
import { Modal } from "../ui/modal";
import { TableSelect } from "../ui/select";
import { usePhone } from "../ui/use-phone";
import { listOf, rememberSort } from "../sort-memory";

export function ownership(game: Game) {
  const statuses = new Set(game.copies?.flatMap((c) => c.status));
  return statuses.has("Owned") ? "Owned" : (Array.from(statuses)[0] ?? "—");
}
const columns = [
  "Year",
  "Players",
  "Time",
  "Plays",
  "Lifetime plays",
  "Last played",
  "Ownership",
  "Rating",
  "Copies",
  "BGG rank",
  "BGG average",
];
const modes = [
  ["Grid", Grid2X2],
  ["List", List],
  ["Table", Table2],
] as const;
const kinds = ["Base games", "Expansions", "Cooperative"];
const ratings = ["Rated", "Unrated"];
const sorts = [
  "Title",
  "Most played",
  "Fewest played",
  "Last played",
  "Longest since played",
  "Newest acquisition",
  "Year",
  "Rating",
];

// One row of single-choice pills in the Refine panel. "Any" clears it.
function Pick({
  label,
  options,
  value,
  set,
  names = {},
}: {
  label: string;
  options: readonly string[];
  value?: string;
  set: (v?: string) => void;
  names?: Record<string, string>;
}) {
  return (
    <div className="toggles" role="group" aria-label={label}>
      <span>{label}</span>
      {["", ...options].map((o) => (
        <button
          key={o}
          aria-pressed={(value ?? "") === o}
          onClick={() => set(o || undefined)}
        >
          {o ? (names[o] ?? o) : "Any"}
        </button>
      ))}
    </div>
  );
}
function Limit({
  label,
  value,
  min,
  set,
}: {
  label: string;
  value: number;
  min: number;
  set: (n: number) => void;
}) {
  return (
    <input
      aria-label={label}
      type="number"
      min={min}
      max={99999}
      defaultValue={value}
      onChange={(e) => {
        if (e.target.validity.valid && e.target.value)
          set(e.target.valueAsNumber);
      }}
      onBlur={(e) => (e.target.value = String(value))}
    />
  );
}

export function LibraryView() {
  const { view, update, library, plays, all, open, prefs } = useExplorer();
  const { mode, filters: f, tab, sort, query } = view;
  const history = gameHistory(plays);
  const lifetime = gameHistory(all.filter((p) => !p.ignored));
  const { data } = useCollection();
  const days = view.inactiveDays ?? 365,
    maxUses = view.maxUses ?? 5;
  const usageNames: Record<Usage, string> = {
    "Used in selection": "Used in selection",
    "Unused in selection": "Unused in selection",
    "Never played": "Never played",
    Inactive: "Inactive " + days + "+ days",
    "Highly rated, underplayed": "Highly rated, ≤ " + maxUses + " plays",
  };
  const usage = view.usage && usageIds(data, view.usage);
  const games = library.games ?? [...new Set(library.plays.map((p) => p.game))];
  const { community } = useCommunity();
  const bgg = (g: Game) => (g.uuid ? community.get(g.uuid) : undefined);
  // A usage refinement already says which games show, also games without
  // plays in the filters.
  const requiresHistory =
    !usage &&
    (f.players.length ||
      f.locations.length ||
      f.mode !== "Any" ||
      f.minMinutes ||
      f.maxMinutes ||
      f.minPlayers ||
      f.maxPlayers);
  const matches = games.filter((game) => {
    if (f.games.length && !f.games.includes(keyFor(game))) return false;
    if (requiresHistory && !history.has(game.id)) return false;
    if (usage && !usage.has(game.id)) return false;
    if (
      (view.kind === "Cooperative" && !game.cooperative) ||
      (view.kind === "Base games" && !game.base) ||
      (view.kind === "Expansions" && (!game.expansion || game.base))
    )
      return false;
    if (
      (view.rating === "Rated" && !game.rating) ||
      (view.rating === "Unrated" && game.rating)
    )
      return false;
    return normalizeSearch(
      [
        game.name,
        game.designers,
        game.year,
        ...(game.copies ?? []).map((c) => c.edition),
      ].join(" "),
    ).includes(normalizeSearch(query));
  });
  const tabs = libraryTabs.map((name) => ({
    name,
    games: matches.filter((g) => inTab(g, name, history.has(g.id))),
  }));
  const selected = tabs.find((t) => t.name === tab)?.games ?? matches;
  function metric(g: Game) {
    const day = (p?: Play) => Number(p?.date.replaceAll("-", "") ?? 0);
    switch (sort) {
      case "Most played":
        return history.get(g.id)?.length ?? 0;
      case "Fewest played":
        return -(history.get(g.id)?.length ?? 0);
      case "Last played":
        return day(history.get(g.id)?.[0]);
      // Oldest last play first. Never played titles go last.
      case "Longest since played": {
        const last = lifetime.get(g.id)?.[0];
        return last ? -day(last) : -Infinity;
      }
      // The newest acquisition date of the copies. A title without a date
      // goes last.
      case "Newest acquisition":
        return Math.max(
          0,
          ...(g.copies ?? []).map((c) =>
            Number(c.acquired?.slice(0, 10).replaceAll("-", "") ?? 0),
          ),
        );
      case "Year":
        return Number(g.year ?? 0);
      case "Rating":
        return Number(g.rating ?? 0);
      case "BGG rank": {
        // Rank 1 first; unranked titles last.
        const rank = bgg(g)?.rank;
        return rank ? 1e9 - rank : -1;
      }
      default:
        return 0;
    }
  }
  selected.sort(
    (a, b) =>
      metric(b) - metric(a) ||
      a.name.localeCompare(b.name, "en", { numeric: true }),
  );
  const { rows, pager } = usePage(selected);
  function cells(game: Game, uses: Play[]) {
    return [
      game.year,
      game.playerRange,
      game.timeRange && game.timeRange + " min",
      uses.length,
      lifetime.get(game.id)?.length ?? 0,
      uses.length ? dateText(uses[0].date, prefs) : undefined,
      ownership(game),
      rating(game) !== undefined ? numberText(rating(game)!, prefs) : undefined,
      game.copies?.length,
      bgg(game)?.rank && "#" + numberText(bgg(game)!.rank!, prefs),
      bgg(game)?.average &&
        numberText(Math.round(bgg(game)!.average! * 100) / 100, prefs),
    ];
  }
  const chips: { label: string; clear: Partial<View> }[] = [
    ...(view.kind ? [{ label: view.kind, clear: { kind: "" } }] : []),
    ...(view.rating ? [{ label: view.rating, clear: { rating: "" } }] : []),
    ...(view.usage
      ? [{ label: usageNames[view.usage], clear: { usage: undefined } }]
      : []),
  ];
  const phone = usePhone();
  const [refining, setRefining] = useState(false);
  const refine = useRef<HTMLDetailsElement>(null);
  // The Refine panel closes on a click outside it or on Escape.
  useEffect(() => {
    const close = (e: Event) => {
      const panel = refine.current;
      if (!panel?.open) return;
      const outside =
        e instanceof KeyboardEvent
          ? e.key === "Escape"
          : !panel.contains(e.target as Node);
      if (outside) panel.open = false;
    };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", close);
    };
  }, []);
  // The table is too wide for a phone: it shows as a list.
  const layout = phone && mode === "Table" ? "List" : mode;
  const refinements = (
    <>
      <Pick
        label="Type"
        options={kinds}
        value={view.kind}
        set={(kind = "") => update({ kind })}
      />
      <Pick
        label="Rating"
        options={ratings}
        value={view.rating}
        set={(rating = "") => update({ rating })}
      />
      <Pick
        label="Usage"
        options={usages}
        value={view.usage}
        names={usageNames}
        set={(usage) => update({ usage: usage as Usage | undefined })}
      />
      {view.usage === "Inactive" && (
        <label className="refine-limit">
          Not played for at least{" "}
          <Limit
            label="Inactive days"
            min={1}
            value={days}
            set={(inactiveDays) => update({ inactiveDays })}
          />{" "}
          days
        </label>
      )}
      {view.usage === "Highly rated, underplayed" && (
        <label className="refine-limit">
          Top quarter by rating, up to{" "}
          <Limit
            label="Maximum lifetime plays"
            min={0}
            value={maxUses}
            set={(maxUses) => update({ maxUses })}
          />{" "}
          lifetime plays
        </label>
      )}
    </>
  );
  return (
    <>
      <div className="library-tabs" role="group" aria-label="Collection status">
        {tabs.map((t) => (
          <button
            key={t.name}
            aria-pressed={t.name === tab}
            onClick={() => update({ tab: t.name })}
          >
            {t.name}
            <small>{numberText(t.games.length, prefs)}</small>
          </button>
        ))}
      </div>
      <div className="toolbar library-toolbar">
        <Find placeholder="Title, designer or edition" />
        {phone ? (
          <button
            className="filter-button refine-button"
            aria-label="Refine the list"
            aria-haspopup="dialog"
            onClick={() => setRefining(true)}
          >
            <SlidersHorizontal size={18} />
            {!!chips.length && <b>{chips.length}</b>}
          </button>
        ) : (
          <details className="refine" ref={refine}>
            <summary aria-label="Refine the list">
              <SlidersHorizontal size={16} />
              Refine
              {!!chips.length && <b>{chips.length}</b>}
            </summary>
            <div className="refine-panel">{refinements}</div>
          </details>
        )}
        <TableSelect
          sort
          label="Sort by"
          value={sort}
          set={(sort) => {
            rememberSort(listOf(view.page, view.section), sort);
            update({ sort });
          }}
          tabs={[
            {
              name: "Sort by",
              choices: [...sorts, ...(community.size ? ["BGG rank"] : [])].map(
                (s) => ({ value: s, label: s }),
              ),
            },
          ]}
        />
        <div className="tabs modes" aria-label="Library layout" role="group">
          {modes.map(([name, Icon]) => (
            <button
              key={name}
              title={name}
              aria-label={name}
              aria-pressed={name === mode}
              onClick={() => update({ mode: name, index: view.index })}
            >
              <Icon size={17} />
            </button>
          ))}
        </div>
      </div>
      {!!chips.length && (
        <div className="chips library-chips">
          <small>In this list</small>
          {chips.map(({ label, clear }) => (
            <button
              key={label}
              aria-label={"Remove " + label}
              onClick={() => update(clear)}
            >
              {label}
              <X size={14} />
            </button>
          ))}
          <button
            className="link"
            onClick={() => update({ kind: "", rating: "", usage: undefined })}
          >
            Clear
          </button>
        </div>
      )}
      {layout === "Table" && (
        <details className="column-options">
          <summary>
            <Settings2 size={16} /> Columns
          </summary>
          {columns.map((c) => (
            <label key={c}>
              <input
                type="checkbox"
                checked={view.columns.includes(c)}
                onChange={(e) =>
                  update({
                    columns: e.target.checked
                      ? [...view.columns, c]
                      : view.columns.filter((v) => v !== c),
                    index: view.index,
                  })
                }
              />
              {c}
            </label>
          ))}
        </details>
      )}
      {!rows.length ? (
        <article>
          <NoRows>No games in this selection.</NoRows>
        </article>
      ) : layout === "Table" ? (
        <article
          className="table-box"
          role="region"
          aria-label="Game library"
          tabIndex={0}
        >
          <table>
            <thead>
              <tr>
                <th>Title</th>
                {columns
                  .filter((c) => view.columns.includes(c))
                  .map((c) => (
                    <th key={c}>{c}</th>
                  ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((g) => (
                <tr key={g.id}>
                  <th>
                    <LinkTo kind="games" item={g} />
                  </th>
                  {cells(g, history.get(g.id) ?? []).map(
                    (value, i) =>
                      view.columns.includes(columns[i]) && (
                        <td key={i}>{value ?? "—"}</td>
                      ),
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </article>
      ) : (
        <div className={"covers covers-" + layout.toLowerCase()}>
          {rows.map((g) => {
            const count = history.get(g.id)?.length ?? 0;
            return (
              <div className="cover" key={g.id}>
                <button
                  className="cover-open"
                  onClick={() => open({ kind: "games", item: g })}
                >
                  <Art game={g} />
                  <span className="cover-title">
                    <strong>{g.name}</strong>
                    <small>
                      {[
                        g.year,
                        g.expansion && !g.base ? "Expansion" : "",
                        g.cooperative ? "Cooperative" : "",
                        g.playerRange && g.playerRange + " players",
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </small>
                  </span>
                  <span className="cover-meta">
                    <b>
                      {count
                        ? numberText(count, prefs) +
                          (count === 1 ? " play" : " plays")
                        : "Unplayed"}
                    </b>
                    {ownership(g) !== "—" && <small>{ownership(g)}</small>}
                  </span>
                </button>
              </div>
            );
          })}
        </div>
      )}
      {pager}
      {refining && phone && (
        <Modal title="Refine the list" close={() => setRefining(false)}>
          <div className="refine-panel">
            <div className="toggles" role="group" aria-label="Layout">
              <span>Layout</span>
              {["Grid", "List"].map((name) => (
                <button
                  key={name}
                  aria-pressed={name === layout}
                  onClick={() => update({ mode: name, index: view.index })}
                >
                  {name}
                </button>
              ))}
            </div>
            {refinements}
          </div>
          <div className="actions">
            <button className="primary" onClick={() => setRefining(false)}>
              Show {numberText(selected.length, prefs)}{" "}
              {selected.length === 1 ? "game" : "games"}
            </button>
          </div>
        </Modal>
      )}
      <p className="caption">
        Plays follow the global filters and include expansion uses once per
        play. Lifetime plays and usage refinements use the full history.
      </p>
    </>
  );
}
