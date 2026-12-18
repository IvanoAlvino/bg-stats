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

type Props = { data: Collection };
const groups: Record<string, (e: Edition) => boolean> = {
  "All copies": () => true,
  "Known prices": (e) => e.price !== undefined,
  Free: (e) => e.price === 0n,
  "Unknown price": (e) => e.price === undefined,
  "Missing currency": (e) => e.price !== undefined && !e.currency,
  "Missing date": (e) => !e.copy.acquired,
  "No linked plays": (e) => !e.linked.length,
  "Linked plays": (e) => !!e.linked.length,
};

function useAmounts() {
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

export function Spending({ data }: Props) {
  const { copies } = useCollectionNavigation(),
    { money } = useAmounts();
  const s = data.spend;
  return (
    <article>
      <h2>Recorded spending</h2>
      <p>
        {s.priced} of {data.copies.length} copies priced · all acquisition dates
      </p>
      <div className="collection-totals">
        {s.totals.map(([code, { total, count }]) => (
          <button
            key={code}
            className="collection-line"
            onClick={() => copies("Known prices", code)}
          >
            <span>
              {code}
              <small>
                {count} priced {count === 1 ? "copy" : "copies"}
              </small>
            </span>
            <strong>{money(total, code)}</strong>
          </button>
        ))}
      </div>
      {!s.totals.length && <p>No priced copies with a known currency.</p>}
      <div className="collection-tags">
        {(
          [
            ["Known prices", s.priced],
            ["Free", s.free],
            ["Unknown price", s.unknown],
            ["Missing currency", s.unlabelled],
          ] as const
        ).map(([name, n]) => (
          <button key={name} onClick={() => copies(name)}>
            {name} · {n}
          </button>
        ))}
      </div>
      <button className="collection-action" onClick={() => copies()}>
        View costs by copy <ArrowUpRight size={16} />
      </button>
    </article>
  );
}

export function Copies({ data }: Props) {
  const { view, prefs, update, open, bounds } = useExplorer(),
    { money } = useAmounts();
  const group = view.copyGroup ?? "All copies",
    currency = view.moneyGroup;
  const term = normalizeSearch(view.query);
  const sort =
    view.collectionSort ??
    (view.acquisitionPeriod ? "Newest acquisition" : "Title");
  const candidates = view.acquisitionPeriod
    ? acquisitions(data.copies, bounds, view.granularity ?? "Year").rows
    : data.copies;
  const found = candidates.filter(
    (e) =>
      groups[group](e) &&
      (!currency || currency === e.currency) &&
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
            : sort === "Most linked plays"
              ? b.linked.length - a.linked.length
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
  const currencies = [
    ...new Set(
      data.copies.map((e) => e.currency).filter((c): c is string => !!c),
    ),
  ].sort();
  return (
    <article>
      <div className="toolbar">
        <Find placeholder="Find a game or edition" />
        <Select
          name="Copy group"
          value={group}
          choices={Object.keys(groups)}
          set={(copyGroup) => update({ copyGroup })}
        />
        <select
          aria-label="Currency"
          value={currency ?? ""}
          onChange={(e) => update({ moneyGroup: e.target.value || undefined })}
        >
          <option value="">All currencies</option>
          {currencies.map((code) => (
            <option key={code}>{code}</option>
          ))}
        </select>
        <Select
          name="Sort copies"
          value={sort}
          choices={[
            "Title",
            "Newest acquisition",
            "Most linked plays",
            "Most hours",
            "Highest price",
            "Highest cost per play",
            "Highest cost per hour",
          ]}
          set={(collectionSort) => update({ collectionSort })}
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
      <h2>Copies & costs · {found.length}</h2>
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
                <td>{copy.acquired ? dateText(copy.acquired, prefs) : "—"}</td>
                <td>{price === 0n ? "Free" : money(price, currency)}</td>
                <td>
                  <Evidence
                    full
                    rows={linked}
                    title={game.name + " · Copy " + index}
                  />
                </td>
                <td>
                  {duration(minutes)}
                  {!!linked.length && (
                    <small>
                      {timed} / {linked.length} timed
                    </small>
                  )}
                </td>
                <td>{money(perPlay, currency, true)}</td>
                <td>{money(perHour, currency, true)}</td>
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
      <div className="collection-tags">
        <span>
          {data.copies.length - undated} of {data.copies.length} dated across
          all years
        </span>
        {selected.totals.map(([code, { total }]) => (
          <span key={code}>{money(total, code)}</span>
        ))}
        <button onClick={() => copies("Missing date")}>
          Missing date · {undated}
        </button>
      </div>
      {page.length ? (
        <Table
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
                    onClick={() => copies(undefined, undefined, period)}
                  >
                    {period} <ArrowUpRight size={14} />
                  </button>
                </th>
                <td>
                  <button
                    className="collection-volume"
                    aria-label={
                      "Show " +
                      items.length +
                      (items.length === 1 ? " copy" : " copies") +
                      " acquired in " +
                      period
                    }
                    onClick={() => copies(undefined, undefined, period)}
                  >
                    <span className="collection-track">
                      <i
                        style={{ width: (100 * items.length) / largest + "%" }}
                      />
                    </span>
                    {items.length}
                  </button>
                </td>
                <td>{new Set(items.map((i) => i.game.id)).size}</td>
                <td>
                  {s.priced} / {items.length}
                </td>
                <td>
                  {s.totals.length
                    ? s.totals.map(([code, { total }]) => (
                        <div key={code}>
                          <button
                            className="link"
                            onClick={() => copies("Known prices", code, period)}
                          >
                            {money(total, code)}
                          </button>
                        </div>
                      ))
                    : "—"}
                  {!!s.unlabelled && (
                    <small>{s.unlabelled} missing currency</small>
                  )}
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
