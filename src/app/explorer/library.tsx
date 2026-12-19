import { Grid2X2, LibraryBig, List, Table2, Settings2 } from "lucide-react";
import { Art } from "../art";
import { useCommunity } from "../discover/catalog";
import type { Game, Play } from "@/domain/preview";
import { libraryTabs, gameHistory, inTab } from "@/domain/explorer";
import { firstPlays } from "@/domain/analytics";
import {
  dateText,
  keyFor,
  normalizeSearch,
  numberText,
} from "@/domain/workspace";
import {
  Find,
  Select,
  Favorite,
  LinkTo,
  NoRows,
  useExplorer,
  usePage,
} from "./shared";

export function ownership(game: Game) {
  const statuses = new Set(game.copies?.flatMap((c) => c.status));
  return statuses.has("Owned") ? "Owned" : (Array.from(statuses)[0] ?? "—");
}
const columns = [
  "Year",
  "Players",
  "Time",
  "Plays",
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
  ["Shelf", LibraryBig],
] as const;
export function LibraryView() {
  const { view, update, library, plays, all, stars, open, prefs } =
    useExplorer();
  const { mode, filters: f, tab, sort, query } = view;
  const history = gameHistory(plays);
  // Games that I played for the first time in the selection.
  const first = firstPlays(all, library.me);
  const fresh = new Set(
    plays.filter((p) => first.has(p)).map((p) => p.game.id),
  );
  const games = library.games ?? [...new Set(library.plays.map((p) => p.game))];
  const favorite = (game: Game) => stars.includes(keyFor(game));
  const { community } = useCommunity();
  const bgg = (g: Game) => (g.uuid ? community.get(g.uuid) : undefined);
  const requiresHistory =
    f.players.length ||
    f.locations.length ||
    f.mode !== "Any" ||
    f.minMinutes ||
    f.maxMinutes ||
    f.minPlayers ||
    f.maxPlayers;
  const matches = games.filter((game) => {
    if (f.games.length && !f.games.includes(keyFor(game))) return false;
    if (requiresHistory && !history.has(game.id)) return false;
    if (
      (view.kind === "Cooperative" && !game.cooperative) ||
      (view.kind === "Base games" && !game.base)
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
    games: matches.filter((g) =>
      inTab(g, name, history.has(g.id), favorite(g), fresh.has(g.id)),
    ),
  }));
  const selected = tabs.find((t) => t.name === tab)!.games;
  function metric(g: Game) {
    switch (sort) {
      case "Most played":
        return history.get(g.id)?.length ?? 0;
      case "Last played":
        return Number(history.get(g.id)?.[0].date.replaceAll("-", "") ?? 0);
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
      uses.length ? dateText(uses[0].date, prefs) : undefined,
      ownership(game),
      game.rating,
      game.copies?.length,
      bgg(game)?.rank && "#" + numberText(bgg(game)!.rank!, prefs),
      bgg(game)?.average &&
        numberText(Math.round(bgg(game)!.average! * 100) / 100, prefs),
    ];
  }
  return (
    <>
      <div className="library-tabs">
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
      <div className="toolbar">
        <Find placeholder="Title, designer or edition" />
        <Select
          name="Game type"
          value={view.kind}
          choices={["Any type", "Cooperative", "Base games"]}
          set={(kind) => update({ kind })}
        />
        <Select
          name="Rating availability"
          value={view.rating}
          choices={["All ratings", "Rated", "Unrated"]}
          set={(rating) => update({ rating })}
        />
        <Select
          name="Sort games"
          value={sort}
          choices={[
            "Title",
            "Most played",
            "Last played",
            "Year",
            "Rating",
            ...(community.size ? ["BGG rank"] : []),
          ]}
          set={(sort) => update({ sort })}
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
      {mode === "Table" && (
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
      ) : mode === "Table" ? (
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
                <th>Favorite</th>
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
                  <td>
                    <Favorite game={g} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </article>
      ) : (
        <div className={"covers covers-" + mode.toLowerCase()}>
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
                        g.expansion ? "Expansion" : "",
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
                <Favorite game={g} />
              </div>
            );
          })}
        </div>
      )}
      {pager}
      <p className="caption">
        Play counts include expansion uses once per play within the current
        filters. Ownership reflects the latest import.
      </p>
    </>
  );
}
