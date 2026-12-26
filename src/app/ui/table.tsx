import { Fragment, useState, type ReactNode } from "react";
import { ArrowDown, ArrowUp, ChevronDown, ChevronsUpDown } from "lucide-react";
import { sortRows, startsDescending, type SortValue } from "@/domain/sort";
import { usePhone } from "./use-phone";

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
 * On a phone the rows show one value at a time (see `Ranked`).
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
  const phone = usePhone();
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
  if (phone)
    return (
      <Ranked<T>
        name={name}
        columns={columns}
        column={column}
        descending={!!order?.descending}
        pick={pick}
        pinned={pinned}
        rows={arrange(rows)}
        sub={sub && ((row) => arrange(sub(row)))}
        rowKey={rowKey}
        rowClass={rowClass}
        className={className}
      />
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

/**
 * The table of a phone. Each row has the name and one value. The buttons
 * above the rows select the value and sort by it. The arrow of a row opens
 * all its values.
 */
function Ranked<T>({
  name,
  columns,
  column,
  descending,
  pick,
  pinned = [],
  rows,
  sub,
  rowKey,
  rowClass,
  className,
}: {
  name: string;
  columns: Column<T>[];
  /** The column that sorts the rows. */
  column?: Column<T>;
  descending: boolean;
  pick: (c: Column<T>) => void;
  pinned?: readonly T[];
  rows: readonly T[];
  sub?: (row: T) => readonly T[];
  rowKey: (row: T) => string | number;
  rowClass?: (row: T) => string | undefined;
  className?: string;
}) {
  const [opened, setOpened] = useState<ReadonlySet<string>>(new Set());
  const [title, ...values] = columns;
  // A sort by name keeps the first value.
  const shown =
    column && column !== title
      ? column
      : (values.find((c) => c.sort) ?? values[0]);
  const rest = values.filter((c) => c !== shown);
  const line = (row: T, child?: boolean) => {
    const key = (child ? "sub-" : "") + rowKey(row);
    const open = opened.has(key);
    return (
      <li
        key={key}
        className={
          [child ? "sub-row" : sub && "group-row", rowClass?.(row)]
            .filter(Boolean)
            .join(" ") || undefined
        }
      >
        <div className="ranked-row">
          <div className="ranked-name">{title.cell(row)}</div>
          {shown && <div className="ranked-value">{shown.cell(row)}</div>}
          {!!rest.length && (
            <button
              type="button"
              className="ranked-open"
              aria-label="All values"
              aria-expanded={open}
              onClick={() => {
                const next = new Set(opened);
                if (!next.delete(key)) next.add(key);
                setOpened(next);
              }}
            >
              <ChevronDown size={17} aria-hidden="true" />
            </button>
          )}
        </div>
        {open && (
          <dl>
            {rest.map((c) => (
              <div key={c.label}>
                <dt>{c.label}</dt>
                <dd>{c.cell(row)}</dd>
              </div>
            ))}
          </dl>
        )}
      </li>
    );
  };
  const Arrow = descending ? ArrowDown : ArrowUp;
  return (
    <div
      role="region"
      aria-label={name}
      className={"ranked" + (className ? " " + className : "")}
    >
      <div className="ranked-by" role="group" aria-label="Value and order">
        {[...values, title]
          .filter((c) => c.sort)
          .map((c) => (
            <button
              key={c.label}
              type="button"
              className={c === shown ? "shown" : undefined}
              aria-pressed={c === column}
              onClick={() => pick(c)}
            >
              {c.label}
              {c === column && (
                <>
                  <Arrow size={13} aria-hidden="true" />
                  <span className="sr-only">
                    {descending ? "descending" : "ascending"}
                  </span>
                </>
              )}
            </button>
          ))}
      </div>
      <ul>
        {pinned.map((row) => line(row))}
        {rows.map((row) =>
          sub ? (
            <Fragment key={rowKey(row)}>
              {line(row)}
              {sub(row).map((r) => line(r, true))}
            </Fragment>
          ) : (
            line(row)
          ),
        )}
      </ul>
    </div>
  );
}
