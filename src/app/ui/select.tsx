import { useEffect, useRef, useState, type ReactNode } from "react";
import { ArrowDownUp, ChevronDown } from "lucide-react";
import { averageMinutes } from "@/domain/scores";
import type { Play } from "@/domain/preview";
import { duration } from "../explorer/shared";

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

/**
 * The select of the app: a button that opens a menu of rows, in one or more
 * tabs. When the choices have plays, each row also shows the average time
 * and the number of plays.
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
  const root = useRef<HTMLDivElement>(null);
  const holding = tabs.findIndex((t) =>
    t.choices.some((c) => c.value === value),
  );
  const [chosen, setChosen] = useState(0);
  const tab = tabs[holding >= 0 && !open ? holding : chosen] ?? tabs[0];
  const rows: TableChoice[] = [
    ...(total ? [{ value: "", label: "All", plays: total }] : []),
    ...tab.choices,
  ];
  const figures = rows.some((r) => r.plays);
  const current = tabs.flatMap((t) => t.choices).find((c) => c.value === value);
  const shown = current?.label ?? (total ? "All" : "");
  const trigger = () =>
    root.current?.querySelector<HTMLElement>(".table-select-button");
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", away);
    return () => document.removeEventListener("pointerdown", away);
  }, [open]);
  const pick = (v: string) => {
    set(v);
    setOpen(false);
    trigger()?.focus();
  };
  return (
    <div
      className="table-select"
      ref={root}
      onKeyDown={(e) => {
        if (e.key === "Escape" && open) {
          e.stopPropagation();
          setOpen(false);
          trigger()?.focus();
        }
      }}
    >
      <button
        type="button"
        className="table-select-button"
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => {
          if (!open) setChosen(Math.max(holding, 0));
          setOpen(!open);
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
      {open && (
        <div className={"table-select-menu" + (figures ? "" : " plain")}>
          {tabs.length > 1 && (
            <div className="table-select-tabs" role="tablist">
              {tabs.map((t, n) => (
                <button
                  key={t.name}
                  type="button"
                  role="tab"
                  aria-selected={t === tab}
                  onClick={() => setChosen(n)}
                >
                  {t.name}
                </button>
              ))}
            </div>
          )}
          {tab.caption && <p className="table-select-caption">{tab.caption}</p>}
          <table role="listbox" aria-label={tab.name}>
            {figures && (
              <thead>
                <tr>
                  <th scope="col">{tab.name}</th>
                  <th scope="col">Average time</th>
                  <th scope="col">Plays</th>
                </tr>
              </thead>
            )}
            <tbody>
              {rows.map((r) => {
                const time = r.plays && averageMinutes(r.plays).mean;
                const on = r.value === value;
                return (
                  <tr
                    key={r.value}
                    role="option"
                    aria-selected={on}
                    className={on ? "picked" : undefined}
                  >
                    <td>
                      <button
                        type="button"
                        autoFocus={on}
                        onClick={() => pick(r.value)}
                        className={r.icon ? "choice-icon" : undefined}
                      >
                        {r.icon}
                        {r.label}
                      </button>
                    </td>
                    {figures && (
                      <>
                        <td>
                          {time === undefined
                            ? "—"
                            : duration(Math.round(time))}
                        </td>
                        <td>{r.plays?.length ?? "—"}</td>
                      </>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
