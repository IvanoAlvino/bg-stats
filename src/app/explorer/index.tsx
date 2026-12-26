import dynamic from "next/dynamic";
import { useEffect, useRef } from "react";
import { MapPin, ChevronLeft, ChevronRight } from "lucide-react";
import { SectionTabs } from "../ui";
import { useSheetDrag } from "../ui/modal";
import { PlayerAvatar } from "../avatar";
import { TableSelect } from "../ui/select";
import { enter, sections } from "../use-navigation";
import { listOf, rememberSort } from "../sort-memory";
import {
  catalog,
  dateText,
  keyFor,
  matchesPlay,
  normalizeSearch,
  numberText,
} from "@/domain/workspace";
import { byFrequency, totals, type Play } from "@/domain/preview";
import { directoryRows } from "@/domain/profile";
import { winsText } from "@/domain/analytics";
import { LibraryView } from "./library";
import { PlayDetails } from "./play";
import { Profile } from "./profile";
import { GameProfile } from "./game";
import {
  Context,
  useExplorer,
  Find,
  Switch,
  Toggles,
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
const Insights = dynamic(() => import("../analytics"), {
  loading: loading("Loading insights…"),
});
const Rankings = dynamic(
  () => import("../analytics").then((m) => m.RankingsPage),
  { loading: loading("Calculating ratings…") },
);

const playSorts = [
  { value: "Newest", label: "Newest first" },
  { value: "Oldest", label: "Oldest first" },
  { value: "Longest", label: "Longest first" },
  { value: "Title", label: "Game name (A–Z)" },
];
function PlaysView() {
  const { plays, view, update, prefs } = useExplorer();
  const { query, sort, mode, notes } = view;
  const firstOnly = view.status === "First plays";
  // History has Timeline and Cards. An old "Table" choice shows as Timeline.
  const layout = mode === "Cards" ? "Cards" : "Timeline";
  // Expansions and roles belong to one game. With more games they mix.
  const single = view.filters.games.length === 1;
  const expansion = single ? view.expansion : "";
  const role = single ? view.role : "";
  const expansions = byFrequency(plays, (p) => p.expansions ?? []);
  const roles = [
    ...new Set(
      plays.flatMap(
        (p) => p.results?.flatMap((r) => (r.role ? [r.role] : [])) ?? [],
      ),
    ),
  ].sort();
  const term = normalizeSearch(query);
  const withExpansion = (p: Play, key: string) =>
    !key || !!p.expansions?.some((g) => keyFor(g) === key);
  const withRole = (p: Play, name: string) =>
    !name || !!p.results?.some((r) => r.role === name);
  // The plays in the filters other than the expansion and the role.
  const others = plays.filter((p) => {
    if (notes && !p.hasNotes) return false;
    if (firstOnly && !p.results?.some((r) => r.first)) return false;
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
  const found = others.filter(
    (p) => withExpansion(p, expansion) && withRole(p, role),
  );
  if (sort === "Oldest") found.reverse();
  if (sort === "Longest") found.sort((a, b) => b.minutes - a.minutes);
  if (sort === "Title")
    found.sort((a, b) => a.game.name.localeCompare(b.game.name, "en"));
  const summary = totals(found);
  return (
    <article className="plays-view">
      <div className="plays-controls">
        <div className="toolbar">
          <Find placeholder="Game, player or location" />
          <TableSelect
            sort
            label="Sort by"
            value={sort}
            set={(sort) => {
              rememberSort(listOf(view.page, view.section), sort);
              update({ sort });
            }}
            tabs={[{ name: "Sort by", choices: playSorts }]}
          />
          <Switch
            name="Play layout"
            options={["Timeline", "Cards"]}
            selected={layout}
            set={(mode) => update({ mode, index: view.index })}
          />
        </div>
        <div className="toolbar">
          <Toggles
            label="Show only"
            options={[
              {
                label: "First plays",
                on: firstOnly,
                set: (on) => update({ status: on ? "First plays" : "Active" }),
              },
              {
                label: "With notes",
                on: notes,
                set: (notes) => update({ notes }),
              },
            ]}
          />
          {single && !!expansions.length && (
            <TableSelect
              label="Expansion"
              value={expansion}
              set={(expansion) => update({ expansion })}
              total={others.filter((p) => withRole(p, role))}
              tabs={[
                {
                  name: "Expansions",
                  choices: expansions.map(({ item }) => ({
                    value: keyFor(item),
                    label: item.name,
                    plays: others.filter(
                      (p) =>
                        withExpansion(p, keyFor(item)) && withRole(p, role),
                    ),
                  })),
                },
              ]}
            />
          )}
          {single && !!roles.length && (
            <TableSelect
              label="Role"
              value={role}
              set={(role) => update({ role })}
              total={others.filter((p) => withExpansion(p, expansion))}
              tabs={[
                {
                  name: "Roles",
                  choices: roles.map((r) => ({
                    value: r,
                    label: r,
                    plays: others.filter(
                      (p) => withRole(p, r) && withExpansion(p, expansion),
                    ),
                  })),
                },
              ]}
            />
          )}
          <p className="ml-auto">
            {numberText(summary.plays, prefs)}{" "}
            {summary.plays === 1 ? "play" : "plays"} · {summary.games}{" "}
            {summary.games === 1 ? "game" : "games"} ·{" "}
            {duration(summary.minutes)}
          </p>
        </div>
      </div>
      <HistoryList items={found} mode={layout} />
    </article>
  );
}

function Directory({ kind }: { kind: "players" | "locations" }) {
  const { view, library, plays, open, prefs, update } = useExplorer();
  const people = kind === "players";
  const get = (p: Play) => (people ? p.players : p.place ? [p.place] : []);
  // Only records with plays in the filters show.
  const items = directoryRows(
    plays,
    catalog(library)[kind],
    get,
    people,
  ).filter(
    (row) =>
      normalizeSearch(row.item.name).includes(normalizeSearch(view.query)) &&
      row.plays.length,
  );
  if (view.sort === "Most plays")
    items.sort((a, b) => b.plays.length - a.plays.length);
  if (view.sort === "Last played")
    items.sort((a, b) => (b.last ?? "").localeCompare(a.last ?? ""));
  // A player without a resolved play is last.
  if (view.sort === "Win rate")
    items.sort((a, b) => (b.result?.rate ?? -1) - (a.result?.rate ?? -1));
  const { rows, pager } = usePage(items);
  return (
    <article className="directory-view">
      <div className="toolbar">
        <Find placeholder={"Search " + kind} />
        <TableSelect
          sort
          label="Sort by"
          value={view.sort}
          tabs={[
            {
              name: "Sort by",
              choices: [
                { value: "Most plays", label: "Most plays first" },
                { value: "Last played", label: "Last played first" },
                ...(people
                  ? [{ value: "Win rate", label: "Highest win rate first" }]
                  : []),
                { value: "Name", label: "Name (A–Z)" },
              ],
            },
          ]}
          set={(sort) => {
            rememberSort(listOf(view.page, view.section), sort);
            update({ sort });
          }}
        />
        <p className="ml-auto">
          {items.length} {kind}
        </p>
      </div>
      {!items.length && <NoRows>No matching {kind}.</NoRows>}
      <div className="games directory">
        {rows.map(({ item, plays: list, games, last, result }) => (
          <button key={item.id} onClick={() => open({ kind, item })}>
            {people ? (
              <PlayerAvatar player={item} />
            ) : (
              <i className="avatar">
                <MapPin size={16} />
              </i>
            )}
            <strong className="flex-1 text-left truncate">{item.name}</strong>
            <span className="directory-facts">
              {result?.rate !== undefined && (
                <span title={winsText(result.wins, result.resolved)}>
                  {Math.round(result.rate * 100)}% won
                </span>
              )}
              <span>
                {numberText(games, prefs)} {games === 1 ? "game" : "games"}
              </span>
              {last && <span>Last {dateText(last, prefs)}</span>}
              <span>
                {numberText(list.length, prefs)}{" "}
                {list.length === 1 ? "play" : "plays"}
              </span>
            </span>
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
      return section === "Sessions" ? (
        <div className="detail-stack activity">
          <Sessions />
        </div>
      ) : (
        <PlaysView />
      );
    case "Games":
      return section === "Library" ? <LibraryView /> : <CollectionInsights />;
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
    case "Locations":
      return <Directory kind="locations" />;
    case "Insights":
      return <Insights />;
    case "Discover":
      return <Discover />;
    case "Reports":
      return <Reports />;
    default:
      return null;
  }
}

// One play in a modal pop-up over the page. Escape, the close button or a
// click outside the card goes back in history, which closes it.
export function PlayPopup(props: ExplorerProps & { play: Play }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current!;
    if (!dialog.open) dialog.showModal();
    return () => dialog.close();
  }, []);
  useEffect(() => {
    ref.current?.scrollTo(0, 0);
  }, [props.play]);
  // The plays of the page, newest first. The pop-up steps through them
  // when its play is one of them.
  const at = props.plays.findIndex((p) => p.uuid === props.play.uuid);
  const newer = at > 0 ? props.plays[at - 1] : undefined,
    older = at >= 0 ? props.plays[at + 1] : undefined;
  // A step replaces the play of the pop-up. Back still closes the pop-up.
  const step = (play?: Play) => play && props.update({ popup: play });
  const drag = useSheetDrag(() => history.back());
  // A swipe to the left shows the older play, to the right the newer play.
  // A score sheet that scrolls sideways keeps its own swipe.
  const touch = useRef<{ x: number; y: number }>(undefined);
  return (
    <Context.Provider value={props}>
      <dialog
        ref={ref}
        className="play-popup explorer"
        aria-label={"Play details · " + props.play.game.name}
        onCancel={(event) => {
          event.preventDefault();
          history.back();
        }}
        onClick={(event) => {
          if (event.target === event.currentTarget) history.back();
        }}
        onKeyDown={(event) => {
          const el = event.target as HTMLElement;
          if (
            el.closest("input, textarea, select, [role=listbox]") ||
            event.altKey ||
            event.ctrlKey ||
            event.metaKey
          )
            return;
          if (event.key === "ArrowLeft") step(newer);
          if (event.key === "ArrowRight") step(older);
        }}
        onTouchStart={(event) => {
          const { clientX: x, clientY: y } = event.touches[0];
          touch.current =
            event.touches.length > 1 ||
            (event.target as HTMLElement).closest(".table-box, input")
              ? undefined
              : { x, y };
        }}
        onTouchEnd={(event) => {
          const from = touch.current;
          touch.current = undefined;
          if (!from) return;
          const x = event.changedTouches[0].clientX - from.x,
            y = event.changedTouches[0].clientY - from.y;
          if (Math.abs(x) < 70 || Math.abs(x) < 2 * Math.abs(y)) return;
          step(x < 0 ? older : newer);
        }}
      >
        <div className="popup-handle" aria-hidden {...drag} />
        <PlayDetails
          key={props.play.uuid}
          play={props.play}
          close={() => history.back()}
        />
        {(newer || older) && (
          <nav className="popup-steps" aria-label="Other plays">
            <button
              className="link"
              disabled={!newer}
              onClick={() => step(newer)}
            >
              <ChevronLeft size={16} /> Newer play
            </button>
            <button
              className="link"
              disabled={!older}
              onClick={() => step(older)}
            >
              Older play <ChevronRight size={16} />
            </button>
          </nav>
        )}
      </dialog>
    </Context.Provider>
  );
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
          ) : target.kind === "games" ? (
            <GameProfile key={target.item.id} game={target.item} />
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
