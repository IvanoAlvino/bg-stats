"use client";
import { useContext, useEffect, useMemo, useRef, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Download,
  Maximize2,
  ShieldCheck,
} from "lucide-react";
import { playDay } from "@/domain/workspace";
import {
  makeReport,
  playYears,
  reportYear,
  type Report,
  type Table,
} from "@/domain/report";
import { palettes, reportPages, type Page } from "@/domain/report-pages";
import {
  formats,
  readOptions,
  spans,
  themes,
  type Options,
  type Section,
} from "@/domain/report-options";
import { Covers } from "../art";
import { Switch, useExplorer, usePage } from "../explorer/shared";
import { EmptyState } from "../ui";
import { Modal } from "../ui/modal";
import { usePhone } from "../ui/use-phone";
import { dataDownload, pdf, picture } from "./download";
import { reportPics, usePictures } from "./images";
import "./style.css";

const notes: Partial<Record<Section, string>> = {
  Players: "Wins and eligible plays count individual results only.",
  Collection:
    "Games that you own now. Uses count plays with the game or with it as an expansion.",
};

/** A small cover or player picture before the name in a data table. */
function Thumb({
  pic,
  name,
  round,
}: {
  pic?: string;
  name: string;
  round?: boolean;
}) {
  const [failed, setFailed] = useState(false);
  if (pic && !failed)
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        className={"report-thumb" + (round ? " round" : "")}
        src={pic}
        alt=""
        loading="lazy"
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
      />
    );
  return (
    <i className={"report-thumb" + (round ? " round" : "")} aria-hidden>
      {round ? Array.from(name)[0] : ""}
    </i>
  );
}

function DataView({ report, table }: { report: Report; table: Table }) {
  const { update } = useExplorer();
  const { rows, pager } = usePage(
    table.rows.map((row, i) => ({ row, pic: table.pics?.[i] })),
    18,
  );
  const pictured = !!table.pics;
  const round = table.title === "Players";
  return (
    <article className="report-data">
      <Switch
        name="Table"
        options={report.tables.map((t) => t.title)}
        selected={table.title}
        set={(v) => update({ reportTable: v as Section, index: 0 })}
      />
      <p className="report-note">
        {table.rows.length} {table.rows.length === 1 ? "row" : "rows"}
        {notes[table.title] ? " · " + notes[table.title] : ""}
      </p>
      {rows.length ? (
        <div className="table-box stacked" tabIndex={0}>
          <table>
            <caption className="sr-only">{table.title}</caption>
            <thead>
              <tr>
                {table.columns.map((c) => (
                  <th key={c}>{c}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map(({ row, pic }, i) => (
                <tr key={i}>
                  {row.map((v, j) => (
                    <td key={j} data-label={j ? table.columns[j] : undefined}>
                      {j === 0 && pictured ? (
                        <span className="report-name">
                          <Thumb pic={pic} name={String(v)} round={round} />
                          {v}
                        </span>
                      ) : (
                        v
                      )}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="report-note">No rows in this period.</p>
      )}
      {pager}
    </article>
  );
}

function Sheet({ page }: { page: Page }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      alt={page.description}
      width={page.width}
      height={page.height}
      src={"data:image/svg+xml;charset=utf-8," + encodeURIComponent(page.svg)}
    />
  );
}

function Pages({
  pages,
  index,
  move,
}: {
  pages: Page[];
  index: number;
  move: (n: number) => void;
}) {
  const [present, setPresent] = useState(false);
  const page = pages[index];
  const step = (by: number) =>
    move(Math.max(0, Math.min(pages.length - 1, index + by)));
  const phone = usePhone();
  const strip = useRef<HTMLDivElement>(null);
  // On a phone the slides are in a strip. It starts at the selected slide.
  useEffect(() => {
    if (phone) strip.current!.scrollLeft = index * strip.current!.clientWidth;
    // Only when the strip shows. After that, the scroll sets the slide.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phone]);
  const slide = (n: number) =>
    strip.current?.scrollTo({
      left: n * strip.current.clientWidth,
      behavior: "smooth",
    });
  return (
    <article className="report-pages">
      <div className="report-stage-frame">
        {phone ? (
          <div
            className="report-slides"
            ref={strip}
            onScroll={(e) => {
              const { scrollLeft, clientWidth } = e.currentTarget;
              const n = Math.round(scrollLeft / clientWidth);
              if (n !== index && pages[n]) move(n);
            }}
          >
            {pages.map((p, i) => (
              <Sheet key={i} page={p} />
            ))}
          </div>
        ) : (
          <Sheet page={page} />
        )}
        <button
          className="report-present"
          aria-label="Present full screen"
          title="Present"
          onClick={() => setPresent(true)}
        >
          <Maximize2 size={16} />
        </button>
      </div>
      {phone && pages.length > 1 && (
        <div className="report-step">
          <button
            aria-label="Previous slide"
            disabled={!index}
            onClick={() => slide(index - 1)}
          >
            <ChevronLeft size={20} />
          </button>
          <span aria-live="polite">
            {index + 1} / {pages.length}
          </span>
          <button
            aria-label="Next slide"
            disabled={index === pages.length - 1}
            onClick={() => slide(index + 1)}
          >
            <ChevronRight size={20} />
          </button>
        </div>
      )}
      {!phone && pages.length > 1 && (
        <div className="report-strip" role="group" aria-label="Slides">
          {pages.map((p, i) => (
            <button
              key={i}
              aria-label={p.label}
              aria-current={i === index ? "true" : undefined}
              onClick={() => move(i)}
            >
              <Sheet page={p} />
            </button>
          ))}
        </div>
      )}
      {present && (
        <Modal title="Presentation" close={() => setPresent(false)}>
          <div
            className="report-stage"
            data-focus
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
                e.preventDefault();
                step(e.key === "ArrowLeft" ? -1 : 1);
              }
            }}
          >
            <Sheet page={page} />
            {pages.length > 1 && (
              <div className="report-step">
                <button
                  aria-label="Previous slide"
                  disabled={!index}
                  onClick={() => step(-1)}
                >
                  <ChevronLeft size={18} />
                </button>
                <span aria-live="polite">
                  {index + 1} / {pages.length}
                </span>
                <button
                  aria-label="Next slide"
                  disabled={index >= pages.length - 1}
                  onClick={() => step(1)}
                >
                  <ChevronRight size={18} />
                </button>
              </div>
            )}
          </div>
        </Modal>
      )}
    </article>
  );
}

export default function Reports() {
  const { all, library, view, update, today, prefs } = useExplorer();
  const covers = useContext(Covers);
  const options = readOptions(view.report);
  const { format, theme } = options;
  const data = format === "Data";
  const yearly = format === "Wrapped" || options.span === "Year";
  const [progress, setProgress] = useState("");
  const [error, setError] = useState("");
  const years = playYears(all, today);
  const year = reportYear(options, all, today);
  const report = useMemo(
    () =>
      makeReport({
        all,
        games: library.games ?? [],
        options,
        today,
        covers,
        cutoff: library.exportedAt
          ? playDay(library.exportedAt, prefs)
          : undefined,
        weekStart: prefs.weekStart,
      }),
    // `options` is a new object on each render; its values are the key.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [all, library, JSON.stringify(options), today, prefs, covers],
  );
  const images = usePictures(data ? [] : reportPics(report));
  const { pages, issue } = useMemo(() => {
    if (data) return { pages: [] };
    try {
      return { pages: reportPages(report, options, images) };
    } catch (e) {
      return {
        pages: [],
        issue: e instanceof Error ? e.message : "Cannot show the pages.",
      };
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [report, data, theme, format, images]);
  const index = Math.max(0, Math.min(view.reportPage ?? 0, pages.length - 1));
  const page = pages[index];
  const table =
    report.tables.find((t) => t.title === view.reportTable) ?? report.tables[0];
  const empty = !report.stats.plays && !(data && report.collection.length);
  function patch(change: Partial<Options>) {
    setError("");
    update({ report: { ...options, ...change }, reportPage: 0 });
  }
  async function download(task: () => void | Promise<void>) {
    setError("");
    setProgress("Preparing the download…");
    try {
      await task();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not make the download.");
    } finally {
      setProgress("");
    }
  }
  const busy = !!progress;
  const name = format + (yearly ? " " + year : "");
  return (
    <div className="detail-stack reports">
      <div className="report-controls">
        <Switch
          name="Format"
          options={formats}
          selected={format}
          set={(v) => patch({ format: v as Options["format"] })}
        />
        {format !== "Wrapped" && (
          <Switch
            name="Period"
            options={spans}
            selected={options.span}
            set={(v) => patch({ span: v as Options["span"] })}
          />
        )}
        {yearly && (
          <div className="report-step">
            <button
              aria-label="Previous year"
              disabled={year <= years.first}
              onClick={() => patch({ year: String(Number(year) - 1) })}
            >
              <ChevronLeft size={18} />
            </button>
            <strong aria-live="polite">{year}</strong>
            <button
              aria-label="Next year"
              disabled={year >= years.last}
              onClick={() => patch({ year: String(Number(year) + 1) })}
            >
              <ChevronRight size={18} />
            </button>
          </div>
        )}
        {!data && (
          <div className="report-themes" role="group" aria-label="Theme">
            {themes.map((t) => {
              const [bg, , , accent] = palettes[t];
              return (
                <button
                  key={t}
                  aria-label={t + " theme"}
                  title={t}
                  aria-pressed={t === theme}
                  style={{
                    background: `linear-gradient(135deg, ${bg} 55%, ${accent} 55%)`,
                  }}
                  onClick={() => patch({ theme: t })}
                />
              );
            })}
          </div>
        )}
        <button
          className="report-safe"
          aria-pressed={options.shareSafe}
          title="Player aliases, no locations and no player pictures"
          onClick={() => patch({ shareSafe: !options.shareSafe })}
        >
          <ShieldCheck size={16} />
          Share-safe
        </button>
        {!empty && (
          <div className="report-downloads">
            {data ? (
              <>
                <button
                  disabled={busy}
                  onClick={() =>
                    download(() => dataDownload(report.tables, table))
                  }
                >
                  CSV
                </button>
                <button
                  className="primary"
                  disabled={busy}
                  onClick={() => download(() => dataDownload(report.tables))}
                >
                  <Download size={16} />
                  Excel
                </button>
              </>
            ) : (
              page && (
                <>
                  <button
                    disabled={busy}
                    title={
                      pages.length > 1 ? "This slide as a picture" : undefined
                    }
                    onClick={() => download(() => picture(page))}
                  >
                    PNG
                  </button>
                  <button
                    className="primary"
                    disabled={busy}
                    onClick={() =>
                      download(() => pdf(pages, name, setProgress))
                    }
                  >
                    <Download size={16} />
                    PDF
                  </button>
                </>
              )
            )}
          </div>
        )}
      </div>
      {progress && <p role="status">{progress}</p>}
      {(error || issue) && <p role="alert">{error || issue}</p>}
      {empty ? (
        <EmptyState title={"No plays in " + (yearly ? year : "your library")}>
          {yearly ? "Go to another year." : "Import plays to make a report."}
        </EmptyState>
      ) : data ? (
        <DataView report={report} table={table} />
      ) : (
        page && (
          <Pages
            key={format}
            pages={pages}
            index={index}
            move={(reportPage) => update({ reportPage })}
          />
        )
      )}
    </div>
  );
}
