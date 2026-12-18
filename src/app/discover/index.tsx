import { gridSuggestions } from "@/domain/goals";
import {
  Clock3,
  Dices,
  UsersRound,
  Compass,
  ArrowRight,
  SlidersHorizontal,
} from "lucide-react";
import {
  useExplorer,
  Find,
  Switch,
  Select,
  Favorite,
  usePage,
} from "../explorer/shared";
import { Evidence } from "../analytics/shared";
import { Art } from "../art";
import { catalog, normalizeSearch } from "@/domain/workspace";
import { discover, draw, type Choices, type Pick } from "@/domain/discovery";
import { useCatalog, CatalogPanel } from "./catalog";
import "./style.css";

function Controls({
  choices,
  buy,
  weights,
}: {
  choices: Choices;
  buy: boolean;
  weights: boolean;
}) {
  const { view, update } = useExplorer();
  const change = (patch: Choices) =>
    update({ discovery: { ...choices, ...patch }, picked: undefined });
  const playerCount = view.filters.players.length;
  return (
    <article className="discovery-filters">
      <div className="discovery-heading">
        <h2>{buy ? "What should I buy?" : "What should we play?"}</h2>
        <button
          className="link"
          onClick={() =>
            update({ discovery: undefined, query: "", picked: undefined })
          }
        >
          Reset choices
        </button>
      </div>
      <div className="pick-fields">
        <label>
          <span>Players</span>
          <input
            type="number"
            placeholder="Any"
            min={1}
            max={10000}
            step="1"
            value={choices.players ?? ""}
            onChange={(e) => {
              if (e.target.validity.valid)
                change({
                  players: e.target.value ? e.target.valueAsNumber : undefined,
                });
            }}
          />
        </label>
        <label>
          <span>Minutes available</span>
          <input
            type="number"
            min={1}
            max={100000}
            step="1"
            placeholder="Any"
            value={choices.minutes ?? ""}
            onChange={(e) => {
              if (e.target.validity.valid)
                change({
                  minutes: e.target.value ? e.target.valueAsNumber : undefined,
                });
            }}
          />
        </label>
        <label>
          <span>Look in</span>
          <Select
            name="Candidate pool"
            choices={
              buy
                ? ["Unowned", "Wishlist"]
                : ["Owned", "Owned favorites", "All games"]
            }
            value={choices.scope ?? (buy ? "Unowned" : "Owned")}
            set={(scope) => change({ scope })}
          />
        </label>
        <label>
          <span>Style</span>
          <Select
            name="Style"
            choices={["Any style", "Cooperative", "Competitive"]}
            value={choices.style ?? "Any style"}
            set={(style) => change({ style })}
          />
        </label>
        <label>
          <span>Prefer</span>
          <Select
            name="Prefer"
            choices={[
              "Balanced",
              ...(buy ? [] : ["Less played"]),
              "Group history",
              "Favorites first",
            ]}
            value={choices.priority ?? "Balanced"}
            set={(priority) => change({ priority })}
          />
        </label>
        {weights && (
          <label>
            <span>Complexity</span>
            <Select
              name="Complexity"
              choices={["Any weight", "Light", "Medium", "Heavy"]}
              value={choices.complexity ?? "Any weight"}
              set={(complexity) => change({ complexity })}
            />
          </label>
        )}
      </div>
      <div className="pick-options">
        <label>
          <input
            type="checkbox"
            checked={!!choices.unknown}
            onChange={(e) => change({ unknown: e.target.checked })}
          />
          Include unknown details
        </label>
        <label>
          <input
            type="checkbox"
            checked={!!choices.expansions}
            onChange={(e) => change({ expansions: e.target.checked })}
          />
          Include expansions
        </label>
        {playerCount > 0 && choices.players !== playerCount && (
          <button
            className="link"
            onClick={() => change({ players: playerCount })}
          >
            Use selected player count ({playerCount})
          </button>
        )}
        {choices.designer && (
          <button
            className="link"
            onClick={() => change({ designer: undefined })}
          >
            {choices.designer} ×
          </button>
        )}
      </div>
      <small>
        {playerCount
          ? playerCount +
            " selected in Filters · " +
            view.filters.match +
            " player match. "
          : "Use Filters to select participants. "}
        The period and play filters shape history. Time uses the longest listed
        duration. {!weights && "Complexity unavailable."}
      </small>
    </article>
  );
}

function Details({
  pick,
  featured = false,
}: {
  pick: Pick;
  featured?: boolean;
}) {
  const { open } = useExplorer();
  const {
    game,
    players,
    time,
    unknown,
    reasons,
    evidence,
    actual,
    timed,
    weight,
    record,
  } = pick;
  return (
    <div className="pick-description">
      <button
        className="pick-name"
        onClick={() => open({ kind: "games", item: game })}
      >
        {game.name}
      </button>
      {!!pick.designers.length && <small>{pick.designers.join(" · ")}</small>}
      <div className="pick-meta">
        <span>
          <UsersRound size={15} />
          {players ?? "Unknown"} players
        </span>
        <span>
          <Clock3 size={15} />
          {time ? time + " min" : "Time unknown"}
        </span>
        {game.cooperative && <span>Cooperative</span>}
        {pick.expansionOnly && <span>Expansion</span>}
        {weight && <span>Weight {weight}</span>}
      </div>
      <div className="pick-tags">
        {reasons.map((reason) => (
          <span key={reason}>{reason}</span>
        ))}
      </div>
      {!!unknown.length && (
        <p className="pick-warning">Check {unknown.join(", ")}</p>
      )}
      {evidence.length > 0 && (
        <small>
          {actual
            ? "Average " +
              actual +
              " min across " +
              timed +
              (timed === 1 ? " timed play · " : " timed plays · ")
            : ""}
          <Evidence title={game.name + " · Matching history"} rows={evidence}>
            View {evidence.length} {evidence.length === 1 ? "play" : "plays"}
          </Evidence>
        </small>
      )}
      {featured && record?.facts && (
        <small>Supplemented by BGG · {record.observedAt?.slice(0, 10)}</small>
      )}
    </div>
  );
}

function Recommendations({
  matches,
  pool,
  uncertain,
  buy,
}: {
  matches: Pick[];
  pool: number;
  uncertain: number;
  buy: boolean;
}) {
  const { view, update, open } = useExplorer();
  const selected = matches.find((m) => m.game.id === view.picked);
  const featured = selected ?? matches[0];
  const { rows, pager } = usePage(
    matches.filter((m) => m !== featured),
    12,
  );
  const weighted = view.weighted ?? false;
  return (
    <>
      <div className="picker-row">
        <strong aria-live="polite">
          {matches.length} {matches.length === 1 ? "match" : "matches"}
        </strong>
        <Find placeholder="Find a game or designer" />
        <Select
          name="Random selection"
          value={weighted ? "Weighted" : "Uniform"}
          choices={["Uniform", "Weighted"]}
          set={(value) => update({ weighted: value === "Weighted" })}
        />
        <button
          className="primary"
          disabled={!matches.length}
          onClick={() => update({ picked: draw(matches, weighted)?.game.id })}
        >
          <Dices size={17} />
          Pick at random
        </button>
      </div>
      {!featured ? (
        <article>
          <h2>
            {buy && !pool
              ? "No unowned candidates in your library"
              : "No matching games"}
          </h2>
          <p>
            {uncertain
              ? "Try including unknown details or relaxing a constraint."
              : "Try a different group size, time limit or game filter."}
          </p>
        </article>
      ) : (
        <article className="pick-feature" aria-live="polite">
          <Art game={featured.game} />
          <div>
            <div className="pick-kicker">
              <Compass size={15} />
              {selected ? "Random pick" : "Top suggestion"}
            </div>
            <Details pick={featured} featured />
            <button
              className="link"
              onClick={() => open({ kind: "games", item: featured.game })}
            >
              Game details <ArrowRight />
            </button>
          </div>
          <Favorite game={featured.game} />
        </article>
      )}
      <details className="pick-help">
        <summary>
          How suggestions work
          {!view.discovery?.unknown && uncertain
            ? " · " + uncertain + " missing details"
            : ""}
        </summary>
        <p>
          Weighted draws favor higher scoring matches. The score reflects the
          reasons shown, including favorites, a confirmed fit and matching play
          history. Missing details lower the weight. Uniform draws give every
          match one chance, including the current pick.
        </p>
        <p>
          {buy
            ? "Candidates come from unowned titles in this backup. Wishlist entries, shared designers with favorites and gaps in your collection earn extra weight. No external marketplace is queried."
            : "The default favors owned games with few plays. Choose Group history to favor games you’ve played with the selected people."}
        </p>
        <p>
          Expansion-only titles need an owned game previously played with them.
          Include unknown details to review expansions without a recorded
          pairing. A past pairing does not verify compatibility.
        </p>
      </details>
      {rows.length > 0 && (
        <>
          <h2>More matches</h2>
          <div className="pick-grid">
            {rows.map((item) => (
              <article key={item.game.id} className="pick-card">
                <Art game={item.game} />
                <Details pick={item} />
                <Favorite game={item.game} />
              </article>
            ))}
          </div>
          {pager}
        </>
      )}
    </>
  );
}

function Designers({ items }: { items: ReturnType<typeof discover>["items"] }) {
  const { view, update, open } = useExplorer();
  const groups = new Map<string, typeof items>();
  for (const item of items)
    for (const d of item.designers) {
      if (!normalizeSearch(d).includes(normalizeSearch(view.query))) continue;
      if (!groups.has(d)) groups.set(d, []);
      groups.get(d)!.push(item);
    }
  const sorted = [...groups].sort(
    ([a, x], [b, y]) => y.length - x.length || a.localeCompare(b, "en"),
  );
  const { rows, pager } = usePage(sorted, 12);
  return (
    <>
      <div className="picker-row">
        <h2>Designers · {groups.size}</h2>
        <Find placeholder="Find a designer" />
      </div>
      {!rows.length && (
        <article>No designer credits match this search.</article>
      )}
      <div className="pick-grid">
        {rows.map(([name, group]) => (
          <article key={name}>
            <h2>{name}</h2>
            <small>
              {group.length} in your library ·{" "}
              {
                group.filter((g) =>
                  g.game.copies?.some((c) => c.status.includes("Owned")),
                ).length
              }{" "}
              owned
            </small>
            {group.slice(0, 4).map(({ game }) => (
              <button
                key={game.id}
                className="designer-title"
                onClick={() => open({ kind: "games", item: game })}
              >
                <Art game={game} />
                {game.name}
              </button>
            ))}
            <div className="pick-options">
              {["Play", "Buy"].map((section) => (
                <button
                  className="link"
                  key={section}
                  onClick={() =>
                    update({
                      section,
                      discovery: {
                        designer: name,
                        scope: section === "Play" ? "All games" : "Unowned",
                        expansions: true,
                        unknown: true,
                      },
                      query: "",
                      picked: undefined,
                    })
                  }
                >
                  {section} suggestions <ArrowRight />
                </button>
              ))}
            </div>
          </article>
        ))}
      </div>
      {pager}
    </>
  );
}

export default function Discover() {
  const { view, update, plays, all, stars, library, goals } = useExplorer();
  const catalogData = useCatalog();
  const { section } = view,
    buy = section === "Buy";
  const games = library.games ?? catalog(library).games;
  const choices = view.discovery ?? {};
  const results = discover({
    games,
    all,
    plays,
    stars,
    selectedGames: view.filters.games,
    choices,
    buy,
    query: view.query,
    records: catalogData.data.records,
    challenges: gridSuggestions(goals.current),
  });
  const weights = results.items.some((i) => i.weight !== undefined);
  return (
    <div className="detail-stack discovery">
      <div className="discovery-heading">
        <Switch
          name="Discover"
          options={["Play", "Buy", "Designers", "BoardGameGeek"]}
          selected={section}
          set={(next) => {
            if (section !== next)
              update({
                section: next,
                query: "",
                picked: undefined,
                discovery: {
                  ...choices,
                  scope: undefined,
                  designer: undefined,
                  priority: undefined,
                },
              });
          }}
        />
        <small>
          <SlidersHorizontal size={14} />{" "}
          {catalogData.data.enabled ? "BGG enabled" : "Local library"}
        </small>
      </div>
      {section === "BoardGameGeek" ? (
        <CatalogPanel games={games} catalog={catalogData} />
      ) : section === "Designers" ? (
        <Designers items={results.items} />
      ) : (
        <>
          <Controls choices={choices} buy={buy} weights={weights} />
          {catalogData.message && <small>{catalogData.message}</small>}
          <Recommendations {...results} buy={buy} />
        </>
      )}
    </div>
  );
}
