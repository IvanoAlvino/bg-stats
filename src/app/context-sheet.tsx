import { ChevronDown, SlidersHorizontal, X } from "lucide-react";
import {
  emptyFilters,
  numberText,
  periods,
  type Filters,
  type Preferences,
} from "@/domain/workspace";
import { periodOptions } from "./filter-dialog";
import { rememberPeriod } from "./period-memory";
import { Modal } from "./ui/modal";

const filterText = (n: number) => n + (n === 1 ? " filter" : " filters");

/** What the numbers on the page count, e.g. "2025 · 2 filters". */
export function ContextPill({
  filters,
  count,
  open,
}: {
  filters: Filters;
  /** The number of active filters, without the period. */
  count: number;
  open: () => void;
}) {
  return (
    <button
      className="context-pill"
      aria-haspopup="dialog"
      aria-label={
        "Period and filters: " +
        filters.period +
        (count ? ", " + filterText(count) : "")
      }
      onClick={open}
    >
      <span>{filters.period}</span>
      {count > 0 && <b>{filterText(count)}</b>}
      <ChevronDown size={15} aria-hidden />
    </button>
  );
}

/** The panel of the pill. A period applies immediately. */
export function ContextSheet({
  filters,
  years,
  active,
  plays,
  prefs,
  apply,
  custom,
  more,
  close,
}: {
  filters: Filters;
  years: string[];
  active: { label: string; clear: Partial<Filters> }[];
  /** The number of plays in the selection. */
  plays: number;
  prefs: Preferences;
  apply: (filters: Filters) => void;
  /** Opens the filters with the dates of a custom period. */
  custom: () => void;
  more: () => void;
  close: () => void;
}) {
  const options = periodOptions(years, filters.period);
  const named = options.filter((p) =>
    (periods as readonly string[]).includes(p),
  );
  const group = (label: string, names: string[]) =>
    !!names.length && (
      <div className="context-periods" role="group" aria-label={label}>
        {names.map((period) => (
          <button
            key={period}
            aria-pressed={period === filters.period}
            onClick={() => {
              if (period === "Custom") return custom();
              rememberPeriod(period);
              apply({ ...filters, period });
            }}
          >
            {period}
          </button>
        ))}
      </div>
    );
  return (
    <Modal title="Period and filters" close={close}>
      {group("Period", named)}
      {group(
        "Year",
        options.filter((p) => !named.includes(p)),
      )}
      {!!active.length && (
        <div className="chips context-filters">
          {active.map(({ label, clear }) => (
            <button
              key={label}
              aria-label={"Remove " + label}
              onClick={() => apply({ ...filters, ...clear })}
            >
              {label}
              <X size={14} />
            </button>
          ))}
          <button className="link" onClick={() => apply(emptyFilters())}>
            Clear all
          </button>
        </div>
      )}
      <div className="actions context-actions">
        <button className="filter-button" onClick={more}>
          <SlidersHorizontal size={16} />
          All filters
        </button>
        <button className="primary" onClick={close}>
          <span aria-live="polite">
            Show {numberText(plays, prefs)} {plays === 1 ? "play" : "plays"}
          </span>
        </button>
      </div>
    </Modal>
  );
}
