import dynamic from "next/dynamic";
import { MapPin, ChevronRight } from "lucide-react";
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

const Reports = dynamic(() => import("../reports"), {
  loading: () => <article role="status">Preparing report…</article>,
});

const Goals = dynamic(() => import("../goals"), {
  loading: () => <article role="status">Loading goals…</article>,
});

const Activity = dynamic(() => import("../activity"), {
  loading: () => <article role="status">Loading activity…</article>,
});

const Discover = dynamic(() => import("../discover"), {
  loading: () => <article role="status">Finding games…</article>,
});

const CollectionInsights = dynamic(() => import("../collection"), {
  loading: () => <article role="status">Loading collection…</article>,
});

const Analytics = dynamic(() => import("../analytics"), {
  loading: () => <article role="status">Loading analytics…</article>,
});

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

function PeoplePlaces() {
  const { view, library, plays, open, prefs, update } = useExplorer();
  const people = view.page === "Players";
  const kind = people ? "players" : "locations";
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

export function Explorer(props: ExplorerProps) {
  const { target, page } = props.view;
  return (
    <Context.Provider value={props}>
      <div className="explorer">
        {target ? (
          target.kind === "play" ? (
            <PlayDetails play={target.play} />
          ) : (
            <Profile kind={target.kind} item={target.item} />
          )
        ) : page === "Reports" ? (
          <Reports />
        ) : page === "Goals" ? (
          <Goals />
        ) : page === "Activity" ? (
          <Activity />
        ) : page === "Discover" ? (
          <Discover />
        ) : page === "Collection" ? (
          <CollectionInsights />
        ) : page === "Analytics" ? (
          <Analytics />
        ) : page === "Games" ? (
          <LibraryView />
        ) : page === "Plays" ? (
          <PlaysView />
        ) : (
          <PeoplePlaces />
        )}
      </div>
    </Context.Provider>
  );
}
