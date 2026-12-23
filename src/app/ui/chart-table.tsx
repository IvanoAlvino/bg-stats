/**
 * The data of a chart as a table, closed until the user opens it. Each row
 * has a button that opens the same plays as a click on the chart, so the
 * keyboard and a screen reader can use the chart.
 */
export function ChartTable({
  caption,
  rows,
  pick,
}: {
  caption: string;
  rows: { label: string; values: (string | number | null | undefined)[] }[];
  pick?: (index: number) => void;
}) {
  return (
    <details className="chart-table">
      <summary>Show as table</summary>
      <table>
        <caption>{caption}</caption>
        <tbody>
          {rows.map((r, i) => (
            <tr key={r.label + i}>
              <th scope="row">
                {pick ? (
                  <button
                    type="button"
                    className="link"
                    onClick={() => pick(i)}
                  >
                    {r.label}
                  </button>
                ) : (
                  r.label
                )}
              </th>
              {r.values.map((v, n) => (
                <td key={n}>{v ?? "—"}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </details>
  );
}
