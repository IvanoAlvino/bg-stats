export type SortValue = string | number | null | undefined;

const missing = (v: SortValue) =>
  v === undefined || v === null || v === "" || Number.isNaN(v);
/**
 * A copy of the rows in the order of one value. A row without a value is
 * always last, in both directions. Rows with equal values keep their order.
 */
export function sortRows<T>(
  rows: readonly T[],
  value: (row: T) => SortValue,
  descending: boolean,
) {
  const sign = descending ? -1 : 1;
  return rows
    .map((row, index) => ({ row, index, v: value(row) }))
    .sort((a, b) => {
      const ma = missing(a.v),
        mb = missing(b.v);
      if (ma || mb) return ma === mb ? a.index - b.index : ma ? 1 : -1;
      const order =
        typeof a.v === "number" && typeof b.v === "number"
          ? a.v - b.v
          : String(a.v).localeCompare(String(b.v), "en", {
              numeric: true,
              sensitivity: "base",
            });
      return order * sign || a.index - b.index;
    })
    .map((r) => r.row);
}
/** Numbers start with the highest value, text starts with A. */
export function startsDescending<T>(
  rows: readonly T[],
  value: (row: T) => SortValue,
) {
  return typeof rows.map(value).find((v) => !missing(v)) === "number";
}
