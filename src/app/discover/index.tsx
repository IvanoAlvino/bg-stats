import { useState } from "react";
import {
  Clock3,
  Dices,
  UsersRound,
  Compass,
  ArrowRight,
  SlidersHorizontal,
} from "lucide-react";
import { useExplorer, Find, Select, usePage } from "../explorer/shared";
import { Modal } from "../ui/modal";
import { TableSelect } from "../ui/select";
import { usePhone } from "../ui/use-phone";
import { Evidence } from "../analytics/shared";
import { Art } from "../art";
import { catalog, normalizeSearch } from "@/domain/workspace";
import {
  discover,
  draw,
  external,
  hot,
  outsideLibrary,
  type Choices,
  type Pick,
} from "@/domain/discovery";
import { useCatalog } from "./catalog";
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
  const phone = usePhone();
  const [open, setOpen] = useState(false);
  const title = buy ? "What should I buy?" : "What should we play?";
  const reset = (
    <button
      className="link"
      onClick={() =>
        update({ discovery: undefined, query: "", picked: undefined })
      }
    >
      Reset choices
    </button>
  );
  const fields = (
    <>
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
                ? ["Unowned", "Wishlist", external, hot]
                : ["Owned", "All games"]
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
    </>
  );
  // On a phone the choices are one line, so the suggestions show first.
  if (phone)
    return (
      <>
        <button
          className="pick-summary"
          aria-haspopup="dialog"
          onClick={() => setOpen(true)}
        >
          <SlidersHorizontal size={18} aria-hidden />
          <span>
            <small>{title}</small>
            <strong>
              {[
                choices.players
                  ? choices.players +
                    (choices.players === 1 ? " player" : " players")
                  : "Any group",
                choices.minutes ? choices.minutes + " min" : "any time",
                choices.scope ?? (buy ? "Unowned" : "Owned"),
                choices.style !== "Any style" && choices.style,
                choices.complexity !== "Any weight" && choices.complexity,
                choices.priority !== "Balanced" && choices.priority,
                choices.designer,
              ]
                .filter(Boolean)
                .join(" · ")}
            </strong>
          </span>
        </button>
        {open && (
          <Modal title={title} close={() => setOpen(false)}>
            {fields}
            <div className="actions">
              {reset}
              <button className="primary" onClick={() => setOpen(false)}>
                Show games
              </button>
            </div>
          </Modal>
        )}
      </>
    );
  return (
    <article className="discovery-filters">
      <div className="discovery-heading">
        <h2>{title}</h2>
        {reset}
      </div>
      {fields}
    </article>
  );
}

const bggLink = (id: number) => ({
  href: "https://boardgamegeek.com/boardgame/" + id,
  target: "_blank",
  rel: "noopener noreferrer",
});
function Credit() {
  return (
    <a
      className="link"
      href="https://boardgamegeek.com"
      target="_blank"
      rel="noopener noreferrer"
    >
      Data from BoardGameGeek
    </a>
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
      {pick.candidate ? (
        <a className="pick-name" {...bggLink(pick.candidate.id)}>
          {game.name}
        </a>
      ) : (
        <button
          className="pick-name"
          onClick={() => open({ kind: "games", item: game })}
        >
          {game.name}
        </button>
      )}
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
      {featured && record?.facts && !pick.candidate && (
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
  ranked,
  live,
}: {
  matches: Pick[];
  pool: number;
  uncertain: number;
  buy: boolean;
  ranked: boolean;
  live: boolean;
}) {
  const { view, update, open } = useExplorer();
  const selected = matches.find((m) => m.game.id === view.picked);
  const featured = selected ?? matches[0];
  const outside = buy && outsideLibrary(view.discovery?.scope),
    trending = view.discovery?.scope === hot;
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
        <TableSelect
          label="Random selection"
          value={weighted ? "Weighted" : "Uniform"}
          tabs={[
            {
              name: "Random selection",
              choices: ["Uniform", "Weighted"].map((v) => ({
                value: v,
                label: v,
              })),
            },
          ]}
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
            {outside && !pool
              ? "No BGG candidates"
              : buy && !pool
                ? "No unowned candidates in your library"
                : "No matching games"}
          </h2>
          <p>
            {outside && !pool
              ? trending
                ? live
                  ? "The BGG hot list is not here yet. Select Settings › Refresh catalog and look again after one minute."
                  : "The BGG hot list needs live BGG access."
                : ranked
                  ? "All top ranked games in the BGG rank file are in your library."
                  : "Upload a BGG rank file in Settings to get ideas from outside your library, or select BGG hot games."
              : uncertain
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
            {featured.candidate ? (
              <a className="link" {...bggLink(featured.candidate.id)}>
                Open on BoardGameGeek <ArrowRight />
              </a>
            ) : (
              <button
                className="link"
                onClick={() => open({ kind: "games", item: featured.game })}
              >
                Game details <ArrowRight />
              </button>
            )}
          </div>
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
          reasons shown, including a confirmed fit and matching play history.
          Missing details lower the weight. Uniform draws give every match one
          chance, including the current pick.
        </p>
        <p>
          {buy
            ? outside
              ? (trending
                  ? "Candidates are the games of the BGG hot list that are not in your library. The list comes with the catalog refresh, at most one time in 12 hours. "
                  : "Candidates are the top 300 ranked base games in your BGG rank file that are not in your library. ") +
                "Designers and mechanics that you play, a fit for your table and the BGG rank add weight. Details show after the catalog refresh gets them from BGG. Only public game IDs go to BGG."
              : "Candidates come from unowned titles in this backup. Wishlist entries and gaps in your collection earn extra weight. Select BGG top ranked or BGG hot games for ideas from outside your library."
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
  const { view, plays, all, library } = useExplorer();
  const catalogData = useCatalog();
  const { section } = view,
    buy = section === "Buy";
  const games = library.games ?? catalog(library).games;
  const choices = view.discovery ?? {};
  const results = discover({
    games,
    all,
    plays,
    selectedGames: view.filters.games,
    choices,
    buy,
    query: view.query,
    records: catalogData.data.records,
    candidates: catalogData.data.candidates,
  });
  const weights =
    results.items.some((i) => i.weight !== undefined) ||
    !!catalogData.data.candidates?.some((c) => c.facts?.weight);
  const credit = catalogData.data.enabled || !!catalogData.data.rankFile;
  return (
    <div className="detail-stack discovery">
      <div className="discovery-heading">
        <small>
          <SlidersHorizontal size={14} />{" "}
          {catalogData.data.enabled ? "BGG enabled" : "Local library"}
          {credit && " · "}
          {credit && <Credit />}
        </small>
      </div>
      {section === "Designers" ? (
        <Designers items={results.items} />
      ) : (
        <>
          <Controls choices={choices} buy={buy} weights={weights} />
          {catalogData.message && <small>{catalogData.message}</small>}
          <Recommendations
            {...results}
            buy={buy}
            ranked={!!catalogData.data.rankFile}
            live={catalogData.data.enabled}
          />
        </>
      )}
    </div>
  );
}
