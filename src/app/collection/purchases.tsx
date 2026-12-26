import { ArrowUpRight } from "lucide-react";
import {
  acquisitions,
  amountText,
  compareCost,
  spending,
  type Collection,
  type Edition,
} from "@/domain/collection";
import { dateText, emptyFilters, normalizeSearch } from "@/domain/workspace";
import { TableSelect } from "../ui/select";
import { Evidence, Table } from "../analytics/shared";
import {
  Find,
  Select,
  Switch,
  duration,
  useExplorer,
  usePage,
} from "../explorer/shared";
import { Art } from "../art";
import { useCollectionNavigation } from "./navigation";
import { rememberSort, sortChoices, storedSort } from "../sort-memory";

type Props = { data: Collection };
const costList = "Games/Cost statistics";
const groups: Record<string, (e: Edition) => boolean> = {
  "All copies": () => true,
  "Known prices": (e) => e.price !== undefined,
  Free: (e) => e.price === 0n,
  "Unknown price": (e) => e.price === undefined,
  "Missing date": (e) => !e.copy.acquired,
};

export function useAmounts() {
  const { prefs } = useExplorer();
  const money = (
    price: bigint | undefined,
    currency?: string,
    rate = false,
  ) => {
    if (price === undefined) return "—";

    const raw = rate ? ((price + 5000n) / 10000n) * 10000n : price;
    const display =
      rate && price > 0n && raw === 0n
        ? "< " + amountText(10000n, prefs.numberFormat)
        : amountText(raw, prefs.numberFormat);
    return display + " " + (currency ?? "· currency unknown");
  };
  return { money };
}

export function Copies({ data }: Props) {
  const { view, prefs, update, open, bounds } = useExplorer(),
    { money } = useAmounts();
  const group = view.copyGroup ?? "All copies";
  const term = normalizeSearch(view.query);
  // A selection on this visit, then the order for one acquisition period,
  // then the order that the user selected last.
  const sort =
    view.collectionSort ??
    (view.acquisitionPeriod
      ? "Newest acquisition"
      : (storedSort(costList) ?? "Title"));
  const candidates = view.acquisitionPeriod
    ? acquisitions(data.copies, bounds, view.granularity ?? "Year").rows
    : data.copies;
  const found = candidates.filter(
    (e) =>
      groups[group](e) &&
      (!view.acquisitionPeriod ||
        e.copy.acquired?.startsWith(view.acquisitionPeriod)) &&
      normalizeSearch(
        [e.game.name, e.copy.edition, e.copy.publishers, e.copy.languages].join(
          " ",
        ),
      ).includes(term),
  );
  found.sort((a, b) => {
    const diff =
      sort === "Highest price"
        ? compareCost(a, b, "price")
        : sort === "Highest cost per hour"
          ? compareCost(a, b, "perHour")
          : sort === "Highest cost per play"
            ? compareCost(a, b, "perPlay")
            : sort === "Newest acquisition"
              ? (b.copy.acquired ?? "").localeCompare(a.copy.acquired ?? "")
              : sort === "Most hours"
                ? b.minutes - a.minutes
                : 0;
    return (
      diff ||
      a.game.name.localeCompare(b.game.name, "en", { numeric: true }) ||
      a.index - b.index
    );
  });
  const { rows, pager } = usePage(found, 20);
  const s = spending(found);
  return (
    <article>
      <div className="toolbar">
        <Find placeholder="Find a game or edition" />
        <TableSelect
          label="Show"
          value={group}
          tabs={[
            {
              name: "Show",
              choices: Object.keys(groups).map((v) => ({ value: v, label: v })),
            },
          ]}
          set={(copyGroup) => update({ copyGroup })}
        />
        <TableSelect
          sort
          label="Sort by"
          value={sort}
          tabs={[
            {
              name: "Sort by",
              choices: sortChoices[costList].map((v) => ({
                value: v,
                label: v,
              })),
            },
          ]}
          set={(collectionSort) => {
            rememberSort(costList, collectionSort);
            update({ collectionSort });
          }}
        />
      </div>
      {view.acquisitionPeriod && (
        <button
          className="collection-action"
          onClick={() => update({ acquisitionPeriod: undefined })}
        >
          Acquired in {view.acquisitionPeriod} ×
        </button>
      )}
      <h2>Cost statistics · {found.length}</h2>
      <p>
        Only plays linked to this copy count, across all dates. Hourly cost uses
        recorded minutes. A dash marks an unavailable value.{" "}
        {sort.startsWith("Highest") &&
          "Prices are ranked within each currency."}
      </p>
      <div className="collection-tags">
        <span>
          {s.priced} of {found.length} priced
        </span>
        {s.totals.map(([code, { total }]) => (
          <span key={code}>{money(total, code)}</span>
        ))}
      </div>
      {rows.length ? (
        <Table
          stacked
          name="Copy costs"
          labels={[
            "Game and edition",
            "Acquired",
            "Price paid",
            "Linked plays",
            "Playtime",
            "Cost / play",
            "Cost / hour",
          ]}
        >
          {rows.map(
            ({
              game,
              index,
              copy,
              price,
              currency,
              linked,
              minutes,
              timed,
              perPlay,
              perHour,
            }) => (
              <tr key={copy.uuid}>
                <th>
                  <button
                    className="collection-title"
                    onClick={() =>
                      open(
                        { kind: "games", item: game, copy: copy.uuid },
                        emptyFilters(),
                      )
                    }
                  >
                    <Art game={game} />
                    <span>
                      {game.name}
                      <small>
                        #{index} · {copy.edition ?? "Unknown edition"}
                        {copy.year ? " (" + copy.year + ")" : ""}
                      </small>
                      <small>
                        {copy.status
                          .filter(
                            (s) => s === "Owned" || s === "Previously owned",
                          )
                          .join(" · ")}
                      </small>
                    </span>
                  </button>
                </th>
                <td data-label="Acquired">
                  {copy.acquired ? dateText(copy.acquired, prefs) : "—"}
                </td>
                <td data-label="Price paid">
                  {price === 0n ? "Free" : money(price, currency)}
                </td>
                <td data-label="Linked plays">
                  <Evidence
                    full
                    rows={linked}
                    title={game.name + " · Copy " + index}
                  />
                </td>
                <td data-label="Playtime">
                  {duration(minutes)}
                  {!!linked.length && (
                    <small>
                      {timed} / {linked.length} timed
                    </small>
                  )}
                </td>
                <td data-label="Cost / play">
                  {money(perPlay, currency, true)}
                </td>
                <td data-label="Cost / hour">
                  {money(perHour, currency, true)}
                </td>
              </tr>
            ),
          )}
        </Table>
      ) : (
        <p>No copies match these filters.</p>
      )}
      {pager}
    </article>
  );
}

export function Acquisitions({ data }: Props) {
  const { view, update, bounds } = useExplorer(),
    { copies } = useCollectionNavigation(),
    { money } = useAmounts();
  const by = view.granularity ?? "Year";
  const { periods, rows, undated } = acquisitions(data.copies, bounds, by);
  const largest = periods.reduce(
    (n, [, items]) => Math.max(n, items.length),
    1,
  );
  const { rows: page, pager } = usePage(periods, 15);
  const selected = spending(rows);
  return (
    <article>
      <div className="collection-controls">
        <h2>
          Acquisitions · {rows.length} {rows.length === 1 ? "copy" : "copies"}
        </h2>
        <Switch
          name="Group acquisitions"
          selected={by}
          options={["Year", "Month"]}
          set={(value) =>
            update({ granularity: value === "Month" ? "Month" : "Year" })
          }
        />
      </div>
      <p>
        Only recorded acquisition dates count. The period applies to these
        dates. Player and location filters apply only to plays.
      </p>
      {/* The money spent on the copies of the period, one figure for each
          currency. */}
      {!!selected.totals.length && (
        <div className="collection-total">
          {selected.totals.map(([code, { total }]) => (
            <div key={code}>
              <small>Total spent</small>
              <strong>{money(total, code)}</strong>
            </div>
          ))}
        </div>
      )}
      <div className="collection-tags">
        <span>
          {selected.priced} of {rows.length} priced{" "}
          {rows.length === 1 ? "copy" : "copies"}
        </span>
        <button onClick={() => copies("Missing date")}>
          Missing date · {undated}
        </button>
      </div>
      {page.length ? (
        <Table
          stacked
          name="Acquisitions"
          labels={[by, "Copies", "Titles", "Priced", "Recorded spending"]}
        >
          {page.map(([period, items]) => {
            const s = spending(items);
            return (
              <tr key={period}>
                <th>
                  <button
                    className="link"
                    onClick={() => copies(undefined, period)}
                  >
                    {period} <ArrowUpRight size={14} />
                  </button>
                </th>
                <td data-label="Copies">
                  <button
                    className="collection-volume"
                    aria-label={
                      "Show " +
                      items.length +
                      (items.length === 1 ? " copy" : " copies") +
                      " acquired in " +
                      period
                    }
                    onClick={() => copies(undefined, period)}
                  >
                    <span className="collection-track">
                      <i
                        style={{ width: (100 * items.length) / largest + "%" }}
                      />
                    </span>
                    {items.length}
                  </button>
                </td>
                <td data-label="Titles">
                  {new Set(items.map((i) => i.game.id)).size}
                </td>
                <td data-label="Priced">
                  {s.priced} / {items.length}
                </td>
                <td data-label="Recorded spending">
                  {s.totals.length
                    ? s.totals.map(([code, { total }]) => (
                        <div key={code}>
                          <button
                            className="link"
                            onClick={() => copies("Known prices", period)}
                          >
                            {money(total, code)}
                          </button>
                        </div>
                      ))
                    : "—"}
                </td>
              </tr>
            );
          })}
        </Table>
      ) : (
        <p>No dated acquisitions in this period.</p>
      )}
      {pager}
    </article>
  );
}
