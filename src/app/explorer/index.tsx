import dynamic from "next/dynamic";
import { MapPin, ChevronRight } from "lucide-react";
import { SectionTabs } from "../ui";
import { enter, sections } from "../use-navigation";
import {
  catalog,
  keyFor,
  matchesPlay,
  normalizeSearch,
  numberText,
} from "@/domain/workspace";
import { byFrequency, totals, type Play } from "@/domain/preview";
import { LibraryView } from "./library";
import { PlayDetails } from "./play";
import { Profile } from "./profile";
import {
  Context,
  useExplorer,
  Find,
  Select,
  Switch,
  NoRows,
  HistoryList,
  duration,
  usePage,
  type ExplorerProps,
} from "./shared";

const loading = (text: string) => () => <article role="status">{text}</article>;
const Reports = dynamic(() => import("../reports"), {
  loading: loading("Preparing report…"),
});
const Goals = dynamic(() => import("../goals"), {
  loading: loading("Loading goals…"),
});
const Calendar = dynamic(
  () => import("../activity/calendar").then((m) => m.Calendar),
  { loading: loading("Loading calendar…") },
);
const Memories = dynamic(
  () => import("../activity/trends").then((m) => m.Memories),
  { loading: loading("Loading memories…") },
);
const Sessions = dynamic(
  () => import("../activity/sessions").then((m) => m.Sessions),
  { loading: loading("Loading sessions…") },
);
const Groups = dynamic(
  () => import("../activity/trends").then((m) => m.Groups),
  { loading: loading("Loading groups…") },
);
const Discover = dynamic(() => import("../discover"), {
  loading: loading("Finding games…"),
});
const CollectionInsights = dynamic(() => import("../collection"), {
  loading: loading("Loading collection…"),
});
const Matches = dynamic(() => import("../discover/matches"), {
  loading: loading("Loading BoardGameGeek matches…"),
});
const Insights = dynamic(() => import("../analytics"), {
  loading: loading("Loading insights…"),
});
const Rankings = dynamic(
  () => import("../analytics").then((m) => m.RankingsPage),
  { loading: loading("Calculating ratings…") },
);

function PlaysView() {
  const { all, plays, view, update, prefs, bounds } = useExplorer();
  const { query, sort, mode, status, expansion, role, notes } = view;
  const source =
    status === "Ignored"
      ? all.filter((p) => p.ignored && matchesPlay(p, view.filters, bounds))
      : plays;
  const expansions = byFrequency(source, (p) => p.expansions ?? []);
  const roles = [
    ...new Set(
      source.flatMap(
        (p) => p.results?.flatMap((r) => (r.role ? [r.role] : [])) ?? [],
      ),
    ),
  ].sort();
  const term = normalizeSearch(query);
  const found = source.filter((p) => {
    if (
      (notes && !p.hasNotes) ||
      (expansion && !p.expansions?.some((g) => keyFor(g) === expansion))
    )
      return false;
    if (role && !p.results?.some((r) => r.role === role)) return false;
    if (
      (status === "With winners" && !p.winners.length) ||
      (status === "No winner recorded" && p.winners.length) ||
      (status === "First plays" && !p.results?.some((r) => r.first))
    )
      return false;
    return (
      !term ||
      normalizeSearch(
        [
          p.game.name,
          p.place?.name,
          p.board,
          ...p.players.map((r) => r.name),
          ...(p.expansions?.map((g) => g.name) ?? []),
        ].join(" "),
      ).includes(term)
    );
  });
  if (sort === "Oldest") found.reverse();
  if (sort === "Longest") found.sort((a, b) => b.minutes - a.minutes);
  if (sort === "Title")
    found.sort((a, b) => a.game.name.localeCompare(b.game.name, "en"));
  const summary = totals(found);
  return (
    <article>
      <div className="toolbar">
        <Find placeholder="Game, player or location" />
        <Select
          name="Play history"
          value={status}
          set={(status) => update({ status, role: "", expansion: "" })}
          choices={[
            "Active",
            "With winners",
            "No winner recorded",
            "First plays",
            ...(view.drill ? [] : ["Ignored"]),
          ]}
        />
        <Select
          name="Sort plays"
          value={sort}
          set={(sort) => update({ sort })}
          choices={["Newest", "Oldest", "Longest", "Title"]}
        />
        <Switch
          name="Play layout"
          options={["Table", "Cards", "Timeline"]}
          selected={mode}
          set={(mode) => update({ mode, index: view.index })}
        />
      </div>
      <div className="toolbar">
        <select
          aria-label="Expansion"
          value={expansion}
          onChange={(e) => update({ expansion: e.target.value })}
        >
          <option value="">All expansions</option>
          {expansions.map(({ item }) => (
            <option key={item.id} value={keyFor(item)}>
              {item.name}
            </option>
          ))}
          {expansion &&
            !expansions.some((e) => keyFor(e.item) === expansion) && (
              <option value={expansion}>Outside filters</option>
            )}
        </select>
        <select
          aria-label="Role"
          value={role}
          onChange={(e) => update({ role: e.target.value })}
        >
          <option value="">All roles</option>
          {[...new Set([...roles, role])].filter(Boolean).map((r) => (
            <option key={r}>{r}</option>
          ))}
        </select>
        <label className="consent">
          <input
            type="checkbox"
            checked={notes}
            onChange={(e) => update({ notes: e.target.checked })}
          />
          With notes
        </label>
        <p className="ml-auto">
          {numberText(summary.plays, prefs)} plays · {summary.games} games ·{" "}
          {duration(summary.minutes)}
        </p>
      </div>
      <HistoryList items={found} mode={mode} />
    </article>
  );
}

function Directory({ kind }: { kind: "players" | "locations" }) {
  const { view, library, plays, open, prefs, update } = useExplorer();
  const people = kind === "players";
  const get = (p: Play) => (people ? p.players : p.place ? [p.place] : []);
  const frequency = new Map(
    byFrequency(plays, get).map((r) => [r.item.id, r.count]),
  );
  const items = catalog(library)[kind].filter(
    (item) =>
      normalizeSearch(item.name).includes(normalizeSearch(view.query)) &&
      (frequency.has(item.id) || view.status === "All records"),
  );
  if (view.sort === "Most plays")
    items.sort(
      (a, b) => (frequency.get(b.id) ?? 0) - (frequency.get(a.id) ?? 0),
    );
  const { rows, pager } = usePage(items);
  return (
    <article>
      <div className="toolbar">
        <Find placeholder={"Search " + kind} />
        <Select
          name="Show records"
          value={view.status}
          choices={["Active", "All records"]}
          set={(status) => update({ status })}
        />
        <Select
          name="Sort records"
          value={view.sort}
          choices={["Name", "Most plays"]}
          set={(sort) => update({ sort })}
        />
        <p className="ml-auto">
          {items.length} {kind}
        </p>
      </div>
      {!items.length && <NoRows>No matching {kind}.</NoRows>}
      <div className="games directory">
        {rows.map((item) => (
          <button key={item.id} onClick={() => open({ kind, item })}>
            <i className="avatar">
              {people ? item.name.slice(0, 1) : <MapPin size={16} />}
            </i>
            <strong className="flex-1 text-left truncate">
              {item.name}
              {people && library.me?.id === item.id ? " · You" : ""}
            </strong>
            {numberText(frequency.get(item.id) ?? 0, prefs)} plays
            <ChevronRight size={16} />
          </button>
        ))}
      </div>
      {pager}
    </article>
  );
}

function Page() {
  const { view } = useExplorer();
  const { page, section } = view;
  switch (page) {
    case "Plays":
      return section === "Calendar" ? (
        <div className="detail-stack activity">
          <Calendar />
          <Memories />
        </div>
      ) : section === "Sessions" ? (
        <div className="detail-stack activity">
          <Sessions />
        </div>
      ) : section === "Locations" ? (
        <Directory kind="locations" />
      ) : (
        <PlaysView />
      );
    case "Games":
      return section === "Library" ? (
        <LibraryView />
      ) : section === "BGG matches" ? (
        <Matches />
      ) : (
        <CollectionInsights />
      );
    case "Players":
      return section === "Rankings" ? (
        <Rankings />
      ) : section === "Groups" ? (
        <div className="detail-stack activity">
          <Groups />
        </div>
      ) : (
        <Directory kind="players" />
      );
    case "Insights":
      return <Insights />;
    case "Goals":
      return <Goals />;
    case "Discover":
      return <Discover />;
    case "Reports":
      return <Reports />;
    default:
      return null;
  }
}

export function Explorer(props: ExplorerProps) {
  const { target, page, section, discovery } = props.view;
  const tabs = sections[page];
  return (
    <Context.Provider value={props}>
      <div className="explorer">
        {target ? (
          target.kind === "play" ? (
            <PlayDetails play={target.play} />
          ) : (
            <Profile kind={target.kind} item={target.item} />
          )
        ) : (
          <>
            {tabs && (
              <SectionTabs
                name={page + " sections"}
                options={tabs}
                selected={section}
                set={(next) =>
                  props.update({
                    ...enter(page, next),
                    ...(page === "Discover"
                      ? {
                          discovery: {
                            ...discovery,
                            scope: undefined,
                            designer: undefined,
                            priority: undefined,
                          },
                        }
                      : {}),
                  })
                }
              />
            )}
            <Page />
          </>
        )}
      </div>
    </Context.Provider>
  );
}
