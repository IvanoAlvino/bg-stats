import type { ReactNode } from "react";
import type { Play, Player } from "@/domain/preview";
import {
  dateText,
  emptyFilters,
  numberText,
  type Filters,
} from "@/domain/workspace";
import { useExplorer } from "../explorer/shared";
import { Face } from "../avatar";
import { TableSelect } from "../ui/select";

export function useFormat() {
  const { prefs } = useExplorer();
  const num = (n?: number) =>
    n === undefined ? "—" : numberText(Math.round(n * 100) / 100 || 0, prefs);
  return {
    num,
    percent: (n?: number) => (n === undefined ? "—" : num(n * 100) + "%"),
    date: (p: Play) => dateText(p.date, prefs),
  };
}
export function Table({
  name,
  labels,
  stacked,
  children,
}: {
  name: string;
  labels: string[];
  /**
   * On a phone each row is a block with its values below each other. Each
   * cell then needs a `data-label`.
   */
  stacked?: boolean;
  children: ReactNode;
}) {
  return (
    <div
      role="region"
      aria-label={name}
      tabIndex={0}
      className={"table-box" + (stacked ? " stacked" : "")}
    >
      <table>
        <thead>
          <tr>
            {labels.map((l, i) => (
              <th key={i} scope="col">
                {l}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}
export function Evidence({
  title,
  rows,
  full,
  filters,
  children,
}: {
  title: string;
  rows: Play[];
  full?: boolean;
  /** The filters of the list that opens. Default: the header filters. */
  filters?: Filters;
  children?: ReactNode;
}) {
  const { inspect, view } = useExplorer();
  const plays = [...new Set(rows)];
  return plays.length ? (
    <button
      className="link"
      title={title}
      onClick={() =>
        inspect(title, plays, filters ?? (full ? emptyFilters() : view.filters))
      }
    >
      {children ?? plays.length}
    </button>
  ) : (
    <>0</>
  );
}
export function Exclusions({
  groups,
  full,
}: {
  groups: Map<string, Play[]>;
  full?: boolean;
}) {
  if (!groups.size) return null;
  return (
    <div className="exceptions">
      <small>Excluded</small>
      {[...groups].map(([reason, rows]) => (
        <Evidence key={reason} title={reason} rows={rows} full={full}>
          {reason} · {rows.length}
        </Evidence>
      ))}
    </div>
  );
}
export function Person({
  label,
  people,
  value,
  set,
}: {
  label: string;
  people: Player[];
  value: number;
  set: (id: number) => void;
}) {
  return (
    <TableSelect
      label={label}
      value={String(value)}
      tabs={[
        {
          name: "Player",
          choices: people.map((p) => ({
            value: String(p.id),
            label: p.name,
            icon: <Face player={p} />,
          })),
        },
      ]}
      set={(v) => set(Number(v))}
    />
  );
}
export function Meter({ rate }: { rate?: number }) {
  const { percent } = useFormat();
  return (
    <div className="a-meter">
      <span>
        <i style={{ width: (rate ?? 0) * 100 + "%" }} />
      </span>
      {percent(rate)}
    </div>
  );
}
