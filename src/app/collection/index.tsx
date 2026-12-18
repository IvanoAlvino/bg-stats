import { ArrowUpRight, Boxes, BookOpen, Puzzle, Layers3 } from "lucide-react";
import {
  collection,
  scopes,
  type Collection,
  type Ownership,
  type TitleList,
} from "@/domain/collection";
import { catalog, dateText } from "@/domain/workspace";
import { useExplorer, Switch, Select, NoRows } from "../explorer/shared";
import { useFormat } from "../analytics/shared";
import { Art } from "../art";
import { Copies, Acquisitions, Spending } from "./purchases";
import Titles from "./titles";
import { clear, useCollectionNavigation } from "./navigation";
import "./style.css";

const sections = ["Overview", "Titles", "Copies & costs", "Acquisitions"];
type Props = { data: Collection };
function Overview({ data }: Props) {
  const { open, view } = useExplorer(),
    { percent, num } = useFormat();
  const { titles, copies } = useCollectionNavigation();
  const { lists } = data;
  const cards = [
    {
      label: "Titles",
      value: data.titles.length,
      icon: BookOpen,
      action: () => titles("All titles"),
    },
    {
      label: "Copies",
      value: data.copies.length,
      icon: Boxes,
      action: () => copies(),
    },
    {
      label: "Expansions",
      value: lists.Expansions.length,
      icon: Puzzle,
      action: () => titles("Expansions"),
    },
    {
      label: "Multiple copies",
      value: lists["Multiple copies"].length,
      icon: Layers3,
      action: () => titles("Multiple copies"),
    },
  ];
  const segments: TitleList[] = [
    "Used in selection",
    "Unused in selection",
    "Never played",
  ];
  const composition: TitleList[] = [
    "Base games",
    "Expansions",
    "Cooperative",
    "Multiple copies",
  ];
  const rediscover = [...lists["Highly rated, underplayed"]]
    .sort((a, b) => Number(b.game.rating) - Number(a.game.rating))
    .slice(0, 4);
  return (
    <>
      <div className="collection-cards">
        {cards.map(({ label, value, icon: Icon, action }) => (
          <button key={label} onClick={action}>
            <span>
              <Icon size={18} />
            </span>
            <div>
              <small>{label}</small>
              <strong>{num(value)}</strong>
            </div>
            <ArrowUpRight size={16} />
          </button>
        ))}
      </div>
      <div className="collection-grid">
        <article>
          <h2>Collection utilization</h2>
          <p>Direct plays and expansion uses within your filters</p>
          <div className="collection-usage">
            <button
              className="collection-ring"
              aria-label="Show used titles"
              onClick={() => titles("Used in selection")}
              style={{
                background:
                  "conic-gradient(var(--accent) " +
                  (data.utilization ?? 0) * 100 +
                  "%,var(--border) 0)",
              }}
            >
              <span>
                <b>{percent(data.utilization)}</b>
                <small>used</small>
              </span>
            </button>
            <div>
              {segments.map((key) => (
                <button
                  key={key}
                  className="collection-line"
                  onClick={() => titles(key)}
                >
                  {key === "Never played" ? "Never played · all time" : key}
                  <b>{lists[key].length}</b>
                </button>
              ))}
            </div>
          </div>
          <button
            className="collection-action"
            onClick={() => titles("Inactive")}
          >
            {lists.Inactive.length} inactive for {view.inactiveDays ?? 365}+
            days <ArrowUpRight size={16} />
          </button>
        </article>
        <Spending data={data} />
        <article>
          <h2>Composition</h2>
          <p>A title can belong to more than one group.</p>
          {composition.map((key) => (
            <button
              className="collection-bar"
              key={key}
              onClick={() => titles(key)}
            >
              <span>{key}</span>
              <span className="collection-track">
                <i
                  style={{
                    width: (100 * lists[key].length) / data.titles.length + "%",
                  }}
                />
              </span>
              <b>{lists[key].length}</b>
            </button>
          ))}
        </article>
        <article>
          <h2>Highly rated, underplayed</h2>
          <p>
            {data.rated
              ? "Top quarter by source rating · up to " +
                (view.maxUses ?? 5) +
                " lifetime uses"
              : "No game ratings in this selection."}
          </p>
          {rediscover.map(({ game, all }) => (
            <button
              className="collection-line collection-title"
              key={game.id}
              onClick={() => open({ kind: "games", item: game })}
            >
              <Art game={game} />
              <span>
                {game.name}
                <small>{all.length} lifetime uses</small>
              </span>
              <b>{num(Number(game.rating))}</b>
            </button>
          ))}
          {!rediscover.length && data.rated > 0 && (
            <p>No titles match this limit.</p>
          )}
          <button
            className="collection-action"
            onClick={() => titles("Highly rated, underplayed")}
          >
            Explore by rating <ArrowUpRight size={16} />
          </button>
        </article>
      </div>
    </>
  );
}

export default function CollectionInsights() {
  const { view, update, library, all, plays, today, prefs } = useExplorer();
  const ownership = view.ownership ?? "Owned now";
  const asOf = library.sample ? "2025-12-31" : today;
  const data = collection(library.games ?? catalog(library).games, all, plays, {
    ownership,
    games: view.filters.games,
    today: asOf,
    days: view.inactiveDays ?? 365,
    maxUses: view.maxUses ?? 5,
  });
  return (
    <div className="detail-stack collection">
      <div className="collection-controls">
        <Switch
          name="Collection views"
          options={sections}
          selected={view.section}
          set={(section) => update({ ...clear, section })}
        />
        <Select
          name="Ownership"
          value={ownership}
          choices={scopes}
          set={(value) => update({ ...clear, ownership: value as Ownership })}
        />
      </div>
      <small>
        Ownership reflects the imported copy statuses. The period applies to
        usage and acquisition dates. Costs use all linked plays.{" "}
        {library.sample &&
          "Sample activity through " + dateText(asOf, prefs) + "."}
      </small>
      {!data.titles.length ? (
        <article>
          <NoRows>No copies match these games and ownership settings.</NoRows>
          {ownership !== "Owned now" && (
            <button
              className="link"
              onClick={() => update({ ownership: "Owned now" })}
            >
              Show owned copies
            </button>
          )}
        </article>
      ) : view.section === "Overview" ? (
        <Overview data={data} />
      ) : view.section === "Titles" ? (
        <Titles data={data} asOf={asOf} />
      ) : view.section === "Acquisitions" ? (
        <Acquisitions data={data} />
      ) : (
        <Copies data={data} />
      )}
    </div>
  );
}
