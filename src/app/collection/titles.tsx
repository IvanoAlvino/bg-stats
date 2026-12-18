import type { Collection, TitleList } from "@/domain/collection";
import { normalizeSearch, dateText, emptyFilters } from "@/domain/workspace";
import { useExplorer, Find, Select, usePage } from "../explorer/shared";
import { Evidence, Table, useFormat } from "../analytics/shared";
import { Art } from "../art";

const sorts = [
  "Title",
  "Most uses",
  "Fewest uses",
  "Longest since played",
  "Rating",
  "Copies",
];

export default function Titles({
  data,
  asOf,
}: {
  data: Collection;
  asOf: string;
}) {
  const { view, update, prefs, open } = useExplorer(),
    { num } = useFormat();
  const list = view.titleList ?? "All titles";
  const sort =
    view.collectionSort ??
    (list === "Inactive"
      ? "Longest since played"
      : list === "Highly rated, underplayed"
        ? "Rating"
        : "Title");
  const term = normalizeSearch(view.query);
  const found = data.lists[list].filter((t) =>
    normalizeSearch(t.game.name).includes(term),
  );
  found.sort((a, b) => {
    const diff =
      sort === "Most uses"
        ? b.uses.length - a.uses.length
        : sort === "Fewest uses"
          ? a.uses.length - b.uses.length
          : sort === "Longest since played"
            ? a.last.localeCompare(b.last)
            : sort === "Rating"
              ? Number(b.game.rating ?? 0) - Number(a.game.rating ?? 0)
              : sort === "Copies"
                ? b.copies.length - a.copies.length
                : 0;
    return (
      diff || a.game.name.localeCompare(b.game.name, "en", { numeric: true })
    );
  });
  const { rows, pager } = usePage(found);
  return (
    <article>
      <div className="toolbar">
        <Find placeholder="Find a title" />
        <Select
          name="Title group"
          value={list}
          choices={Object.keys(data.lists)}
          set={(value) =>
            update({ titleList: value as TitleList, collectionSort: undefined })
          }
        />
        <Select
          name="Sort titles"
          value={sort}
          choices={sorts}
          set={(collectionSort) => update({ collectionSort })}
        />
      </div>
      {list === "Inactive" && (
        <label className="collection-limit">
          Inactive for at least{" "}
          <input
            aria-label="Inactive days"
            type="number"
            min={1}
            max={99999}
            defaultValue={view.inactiveDays ?? 365}
            onChange={(e) => {
              if (e.target.validity.valid && e.target.value)
                update({ inactiveDays: e.target.valueAsNumber });
            }}
            onBlur={(e) => (e.target.value = String(view.inactiveDays ?? 365))}
          />{" "}
          days through {dateText(asOf, prefs)} · previously played titles only
        </label>
      )}
      {list === "Highly rated, underplayed" && (
        <label className="collection-limit">
          Up to{" "}
          <input
            aria-label="Maximum lifetime uses"
            type="number"
            min={0}
            max={99999}
            defaultValue={view.maxUses ?? 5}
            onChange={(e) => {
              if (e.target.validity.valid && e.target.value)
                update({ maxUses: e.target.valueAsNumber });
            }}
            onBlur={(e) => (e.target.value = String(view.maxUses ?? 5))}
          />{" "}
          lifetime uses ·{" "}
          {data.rated
            ? "Top quarter of " +
              data.rated +
              " rated titles, including ties at " +
              num(data.threshold)
            : "No game ratings available"}
        </label>
      )}
      <h2>
        {list} · {found.length}
      </h2>
      <p>
        Direct plays and expansion uses follow your filters. Lifetime uses and
        last played include the full active history.
      </p>
      {rows.length ? (
        <Table
          name="Collection titles"
          labels={[
            "Game",
            "Copies",
            "Direct plays",
            "Expansion uses",
            "Lifetime uses",
            "Last played",
            "Source rating",
          ]}
        >
          {rows.map(({ game, copies, primary, expansions, all, last }) => (
            <tr key={game.id}>
              <th>
                <button
                  className="collection-title"
                  onClick={() => open({ kind: "games", item: game })}
                >
                  <Art game={game} />
                  {game.name}
                </button>
              </th>
              <td>
                <button
                  className="link"
                  title={"Copies of " + game.name}
                  onClick={() =>
                    open(
                      { kind: "games", item: game, copy: copies[0].copy.uuid },
                      emptyFilters(),
                    )
                  }
                >
                  {copies.length}
                </button>
              </td>
              <td>
                <Evidence
                  rows={primary}
                  title={game.name + " · Direct plays"}
                />
              </td>
              <td>
                <Evidence
                  rows={expansions}
                  title={game.name + " · Expansion uses"}
                />
              </td>
              <td>
                <Evidence full rows={all} title={game.name + " · All uses"} />
              </td>
              <td>{last ? dateText(last, prefs) : "Never"}</td>
              <td>{game.rating ? num(Number(game.rating)) : "—"}</td>
            </tr>
          ))}
        </Table>
      ) : (
        <p>No titles match this group and search.</p>
      )}
      {pager}
    </article>
  );
}
