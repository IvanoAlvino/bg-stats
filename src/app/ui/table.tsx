import { Fragment, useState, type ReactNode } from "react";
import { ArrowDown, ArrowUp, ChevronsUpDown } from "lucide-react";
import { sortRows, startsDescending, type SortValue } from "@/domain/sort";

export type Column<T> = {
  label: string;
  /** The value to sort by. A column without it does not sort. */
  sort?: (row: T) => SortValue;
  cell: (row: T) => ReactNode;
  className?: string;
};

type Order = { label: string; descending: boolean };
// The order of each table, by name. A table that shows again (for example
// after Back from a detail page) starts with the order it had.
const orders = new Map<string, Order>();

/**
 * The table of the application. A click on a column header sorts the rows,
 * a second click reverses the order. The first column is the row header.
 * With `sub`, each row starts a group: the groups sort by their main row
 * and the rows of a group sort inside the group.
 */
export function DataTable<T>({
  name,
  columns,
  rows,
  rowKey,
  rowClass,
  sub,
  pinned,
  className,
}: {
  name: string;
  columns: Column<T>[];
  rows: readonly T[];
  rowKey: (row: T) => string | number;
  rowClass?: (row: T) => string | undefined;
  sub?: (row: T) => readonly T[];
  /** Rows that stay on top in every order, for example a total. */
  pinned?: readonly T[];
  className?: string;
}) {
  const [order, keep] = useState(() => orders.get(name));
  const setOrder = (next: Order) => {
    orders.set(name, next);
    keep(next);
  };
  // A table can change its columns. An order of a column that is gone is off.
  const column = columns.find((c) => c.label === order?.label && c.sort);
  const arrange = (list: readonly T[]) =>
    column ? sortRows(list, column.sort!, order!.descending) : list;
  const pick = (c: Column<T>) =>
    setOrder(
      column === c
        ? { label: c.label, descending: !order!.descending }
        : { label: c.label, descending: startsDescending(rows, c.sort!) },
    );
  const line = (row: T, child?: boolean) => (
    <tr
      key={(child ? "sub-" : "") + rowKey(row)}
      className={
        [child ? "sub-row" : sub && "group-row", rowClass?.(row)]
          .filter(Boolean)
          .join(" ") || undefined
      }
    >
      {columns.map((c, i) =>
        i ? (
          <td key={c.label} className={c.className}>
            {c.cell(row)}
          </td>
        ) : (
          <th key={c.label} scope="row" className={c.className}>
            {c.cell(row)}
          </th>
        ),
      )}
    </tr>
  );
  return (
    <div
      role="region"
      aria-label={name}
      tabIndex={0}
      className={"table-box" + (className ? " " + className : "")}
    >
      <table>
        <thead>
          <tr>
            {columns.map((c) => {
              const on = column === c;
              const Icon = !on
                ? ChevronsUpDown
                : order!.descending
                  ? ArrowDown
                  : ArrowUp;
              return (
                <th
                  key={c.label}
                  scope="col"
                  className={c.className}
                  aria-sort={
                    on
                      ? order!.descending
                        ? "descending"
                        : "ascending"
                      : undefined
                  }
                >
                  {c.sort ? (
                    <button
                      type="button"
                      className="sort"
                      title={"Sort by " + c.label}
                      onClick={() => pick(c)}
                    >
                      {c.label}
                      <Icon size={13} aria-hidden="true" />
                    </button>
                  ) : (
                    c.label
                  )}
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody>
          {pinned?.map((row) => line(row))}
          {arrange(rows).map((row) =>
            sub ? (
              <Fragment key={rowKey(row)}>
                {line(row)}
                {arrange(sub(row)).map((r) => line(r, true))}
              </Fragment>
            ) : (
              line(row)
            ),
          )}
        </tbody>
      </table>
    </div>
  );
}
