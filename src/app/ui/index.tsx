import { useEffect, useRef, type ReactNode } from "react";
import { ChevronRight } from "lucide-react";

// Shared building blocks. Every page uses these, so a stat, a tab strip or an
// empty result looks and behaves the same wherever it appears.

export function SectionTabs({
  name,
  options,
  selected,
  set,
  children,
}: {
  name: string;
  options: readonly string[];
  selected: string;
  set: (v: string) => void;
  children?: ReactNode;
}) {
  const strip = useRef<HTMLDivElement>(null);
  // On a phone the tabs scroll sideways. Keep the selected tab in view.
  useEffect(() => {
    const box = strip.current!;
    const tab = box.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (tab)
      box.scrollLeft +=
        tab.getBoundingClientRect().left -
        box.getBoundingClientRect().left -
        (box.clientWidth - tab.offsetWidth) / 2;
  }, [selected]);
  return (
    <div className="section-bar">
      <div
        className="tabs section-tabs"
        role="group"
        aria-label={name}
        ref={strip}
      >
        {options.map((option) => (
          <button
            key={option}
            aria-pressed={selected === option}
            onClick={() => selected !== option && set(option)}
          >
            {option}
          </button>
        ))}
      </div>
      {children && <div className="section-actions">{children}</div>}
    </div>
  );
}

export type Stat = {
  label: string;
  value?: ReactNode;
  note?: ReactNode;
  /** Free content in place of the value and the note, for example a chart. */
  body?: ReactNode;
};
export function StatRow({ stats }: { stats: Stat[] }) {
  return (
    <div className="stat-row">
      {stats.map(({ label, value, note, body }) => (
        <article key={label} className={"stat" + (body ? " wide" : "")}>
          <small>{label}</small>
          {body ?? <b>{value}</b>}
          {!body && note !== undefined && <small>{note}</small>}
        </article>
      ))}
    </div>
  );
}

export function EmptyState({
  title,
  children,
  action,
}: {
  title: string;
  children?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <article className="empty-state" role="status">
      <h2>{title}</h2>
      {children && <p>{children}</p>}
      {action}
    </article>
  );
}

export function Crumbs({
  items,
}: {
  items: { label: string; go?: () => void }[];
}) {
  return (
    <nav className="crumb" aria-label="Breadcrumb">
      {items.map(({ label, go }, i) => (
        <span key={i}>
          {i > 0 && <ChevronRight size={14} aria-hidden />}
          {go && i < items.length - 1 ? (
            <button className="link" onClick={go}>
              {label}
            </button>
          ) : (
            <strong aria-current={i === items.length - 1 ? "page" : undefined}>
              {label}
            </strong>
          )}
        </span>
      ))}
    </nav>
  );
}
