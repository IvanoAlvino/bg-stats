import { ArrowUpRight, BookOpen, Puzzle, CircleDashed } from "lucide-react";
import type { Collection, TitleList, Usage } from "@/domain/collection";
import { dateText } from "@/domain/workspace";
import { rating } from "@/domain/game";
import { useExplorer, NoRows } from "../explorer/shared";
import { useFormat } from "../analytics/shared";
import { Art } from "../art";
import { Copies, Acquisitions, Spending } from "./purchases";
import { useCollection, useCollectionNavigation } from "./navigation";

type Props = { data: Collection };
function Overview({ data }: Props) {
  const { open, view } = useExplorer(),
    { percent, num } = useFormat();
  const { library } = useCollectionNavigation();
  const { lists } = data;
  // Each number opens the Library with the same titles.
  const usage = (usage: Usage, sort?: string) =>
    library({ usage, ...(sort ? { sort } : {}) });
  const kind = (kind: string) => library({ kind });
  const cards = [
    {
      label: "Titles",
      value: data.titles.length,
      icon: BookOpen,
      action: () => library(),
    },
    {
      label: "Expansions",
      value: lists.Expansions.length,
      icon: Puzzle,
      action: () => kind("Expansions"),
    },
    {
      label: "Never played",
      value: lists["Never played"].length,
      icon: CircleDashed,
      action: () => usage("Never played"),
    },
  ];
  const segments: Usage[] = [
    "Used in selection",
    "Unused in selection",
    "Never played",
  ];
  const composition: TitleList[] = ["Base games", "Expansions", "Cooperative"];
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
              onClick={() => usage("Used in selection", "Most played")}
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
                  onClick={() => usage(key)}
                >
                  {key === "Never played" ? "Never played · all time" : key}
                  <b>{lists[key].length}</b>
                </button>
              ))}
            </div>
          </div>
          <button
            className="collection-action"
            onClick={() => usage("Inactive", "Longest since played")}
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
              onClick={() => kind(key)}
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
              <b>{num(rating(game))}</b>
            </button>
          ))}
          {!rediscover.length && data.rated > 0 && (
            <p>No titles match this limit.</p>
          )}
          <button
            className="collection-action"
            onClick={() => usage("Highly rated, underplayed", "Rating")}
          >
            Explore by rating <ArrowUpRight size={16} />
          </button>
        </article>
      </div>
    </>
  );
}

export default function CollectionInsights() {
  const { view, library, prefs } = useExplorer();
  const { data, asOf } = useCollection();
  return (
    <div className="detail-stack collection">
      <small>
        The period applies to usage and acquisition dates. Costs use all linked
        plays.{" "}
        {library.sample &&
          "Sample activity through " + dateText(asOf, prefs) + "."}
      </small>
      {!data.titles.length ? (
        <article>
          <NoRows>No owned games match these filters.</NoRows>
        </article>
      ) : view.section === "Library statistics" ? (
        <Overview data={data} />
      ) : view.section === "Acquisitions" ? (
        <Acquisitions data={data} />
      ) : (
        <Copies data={data} />
      )}
    </div>
  );
}
