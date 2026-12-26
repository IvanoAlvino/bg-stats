import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { ArrowDownUp, ChevronDown } from "lucide-react";
import { averageMinutes } from "@/domain/scores";
import type { Play } from "@/domain/preview";
import { duration } from "../explorer/shared";
import { Modal } from "./modal";
import { usePhone } from "./use-phone";

export type TableChoice = {
  value: string;
  label: string;
  plays?: Play[];
  /** Shows before the label, e.g. the picture of a player. */
  icon?: ReactNode;
};
export type TableTab = {
  name: string;
  caption?: string;
  choices: TableChoice[];
};

/** A list with more rows than this has a search field. */
const searchFrom = 10;

/**
 * The select of the app: a button that opens a menu of rows, in one or more
 * tabs. When the choices have plays, each row also shows the average time
 * and the number of plays. The arrow keys, Home and End move between the
 * rows, Enter or Space selects. A long list has a search field; a short list
 * goes to the row that starts with the typed letters. On a phone the menu is
 * a panel at the bottom of the screen.
 */
export function TableSelect({
  label,
  value,
  tabs,
  total,
  sort,
  set,
}: {
  label: string;
  value: string;
  tabs: TableTab[];
  /** The plays of the "All" row. Without it, there is no "All" row. */
  total?: Play[];
  /** Show the sort icon. */
  sort?: boolean;
  set: (v: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  // The menu opens to the left when it does not fit to the right.
  const [flip, setFlip] = useState(false);
  const phone = usePhone();
  const root = useRef<HTMLDivElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const typed = useRef({ text: "", at: 0 });
  const holding = tabs.findIndex((t) =>
    t.choices.some((c) => c.value === value),
  );
  const [chosen, setChosen] = useState(0);
  const tab = tabs[holding >= 0 && !open ? holding : chosen] ?? tabs[0];
  const all: TableChoice[] = [
    ...(total ? [{ value: "", label: "All", plays: total }] : []),
    ...tab.choices,
  ];
  const searchable = all.length > searchFrom;
  const needle = query.trim().toLowerCase();
  const rows = needle
    ? all.filter((r) => r.label.toLowerCase().includes(needle))
    : all;
  const figures = all.some((r) => r.plays);
  const current = tabs.flatMap((t) => t.choices).find((c) => c.value === value);
  const shown = current?.label ?? (total ? "All" : "");
  const trigger = () =>
    root.current?.querySelector<HTMLElement>(".table-select-button");
  const options = () => [
    ...(menu.current?.querySelectorAll<HTMLElement>('[role="option"]') ?? []),
  ];
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", away);
    return () => document.removeEventListener("pointerdown", away);
  }, [open]);
  useLayoutEffect(() => {
    // The panel of a phone sets its own focus. A focus on the search field
    // would open the keyboard over the list.
    if (!open || phone || !menu.current || !root.current) return;
    const left = root.current.getBoundingClientRect().left;
    setFlip(left + menu.current.offsetWidth > window.innerWidth - 8);
    (
      menu.current.querySelector<HTMLElement>("input") ??
      menu.current.querySelector<HTMLElement>('[aria-selected="true"]') ??
      options()[0]
    )?.focus();
    // Only when the menu opens or shows a different tab.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, tab]);
  const close = () => {
    setOpen(false);
    setQuery("");
    trigger()?.focus();
  };
  const pick = (v: string) => {
    set(v);
    close();
  };
  const keys = (e: KeyboardEvent) => {
    if (!open) return;
    if (e.key === "Escape") {
      e.stopPropagation();
      close();
      return;
    }
    const list = options();
    const at = list.indexOf(document.activeElement as HTMLElement);
    const inField = document.activeElement instanceof HTMLInputElement;
    const go = (n: number) => {
      e.preventDefault();
      list[Math.max(0, Math.min(list.length - 1, n))]?.focus();
    };
    if (e.key === "ArrowDown") go(at + 1);
    else if (e.key === "ArrowUp") {
      if (at <= 0 && searchable) {
        e.preventDefault();
        menu.current?.querySelector<HTMLElement>("input")?.focus();
      } else go(at - 1);
    } else if (e.key === "Home" && !inField) go(0);
    else if (e.key === "End" && !inField) go(list.length - 1);
    else if (e.key === "Enter" && inField) {
      e.preventDefault();
      if (rows.length) pick(rows[0].value);
    } else if ((e.key === "Enter" || e.key === " ") && at >= 0) {
      e.preventDefault();
      pick(rows[at].value);
    } else if (
      !inField &&
      e.key.length === 1 &&
      !e.ctrlKey &&
      !e.metaKey &&
      !e.altKey
    ) {
      // Type-ahead: letters typed in sequence find the row.
      const now = Date.now();
      const t = typed.current;
      t.text = (now - t.at > 700 ? "" : t.text) + e.key.toLowerCase();
      t.at = now;
      const n = rows.findIndex((r) => r.label.toLowerCase().startsWith(t.text));
      if (n >= 0) go(n);
    }
  };
  const content = (
    <>
      {tabs.length > 1 && (
        <div className="table-select-tabs" role="tablist">
          {tabs.map((t, n) => (
            <button
              key={t.name}
              type="button"
              role="tab"
              aria-selected={t === tab}
              onClick={() => {
                setChosen(n);
                setQuery("");
              }}
            >
              {t.name}
            </button>
          ))}
        </div>
      )}
      {tab.caption && <p className="table-select-caption">{tab.caption}</p>}
      {searchable && (
        <input
          className="table-select-search"
          type="search"
          aria-label={"Search " + label}
          placeholder="Search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      )}
      <div
        className="table-select-list"
        role="listbox"
        aria-label={tab.name || label}
      >
        {figures && (
          <div className="table-select-head" aria-hidden>
            <span>{tab.name}</span>
            <span>Average time</span>
            <span>Plays</span>
          </div>
        )}
        {rows.map((r) => {
          const time = r.plays && averageMinutes(r.plays).mean;
          const on = r.value === value;
          return (
            <div
              key={r.value}
              role="option"
              tabIndex={-1}
              aria-selected={on}
              data-focus={on || undefined}
              className={on ? "picked" : undefined}
              onClick={() => pick(r.value)}
            >
              <span className={r.icon ? "choice-icon" : undefined}>
                {r.icon}
                {r.label}
              </span>
              {figures && (
                <>
                  <span>
                    {time === undefined ? "—" : duration(Math.round(time))}
                  </span>
                  <span>{r.plays?.length ?? "—"}</span>
                </>
              )}
            </div>
          );
        })}
      </div>
      {!rows.length && <p className="table-select-caption">No match</p>}
    </>
  );
  return (
    <div
      className={"table-select" + (sort ? " sort-select" : "")}
      ref={root}
      onKeyDown={keys}
    >
      <button
        type="button"
        className="table-select-button"
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => {
          if (open) return close();
          setChosen(Math.max(holding, 0));
          setOpen(true);
        }}
      >
        {sort && <ArrowDownUp size={15} aria-hidden />}
        <span>{label}</span>
        <strong className={current?.icon ? "choice-icon" : undefined}>
          {current?.icon}
          {shown}
        </strong>
        <ChevronDown size={15} aria-hidden />
      </button>
      {open &&
        (phone ? (
          <Modal title={label} close={close} className="select-panel">
            <div ref={menu}>{content}</div>
          </Modal>
        ) : (
          <div
            ref={menu}
            className={
              "table-select-menu" +
              (figures ? "" : " plain") +
              (flip ? " flip" : "")
            }
          >
            {content}
          </div>
        ))}
    </div>
  );
}
