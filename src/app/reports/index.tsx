"use client";
import { useMemo, useState } from "react";
import {
  Bookmark,
  ChevronLeft,
  ChevronRight,
  Download,
  Presentation,
  ShieldCheck,
} from "lucide-react";
import { comparisons } from "@/domain/layout";
import { playDay } from "@/domain/workspace";
import { makeReport, type Report, type Table } from "@/domain/report";
import { reportPages, type Page } from "@/domain/report-pages";
import {
  annual,
  defaultsPrivacy,
  formats,
  initialOptions,
  sections,
  themes,
  type Options,
  type Section,
} from "@/domain/templates";
import {
  NoRows,
  Select,
  Switch,
  useExplorer,
  usePage,
} from "../explorer/shared";
import { Modal } from "../workspace-dialogs";
import { Templates } from "./templates";
import { dataDownload, pdf, picture } from "./download";
import "./style.css";

function DataTable({ table, report }: { table: Table; report: Report }) {
  const { update } = useExplorer();
  const { rows, pager } = usePage(table.rows, 18);
  return (
    <article>
      <div className="report-row">
        <h2>Data preview</h2>
        <Select
          name="Report table"
          choices={report.tables.map((t) => t.title)}
          value={table.title}
          set={(v) => update({ reportTable: v as Section })}
        />
        <span>{table.rows.length} rows</span>
      </div>
      {table.title === "Collection" && (
        <p>
          Currently owned titles in the game selection. Uses include expansions
          and follow all play filters.
        </p>
      )}
      {table.title === "Players" && (
        <p>Wins and eligible plays count individual results only.</p>
      )}
      {rows.length ? (
        <div className="table-box" tabIndex={0}>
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
              {rows.map((row, i) => (
                <tr key={i}>
                  {row.map((v, j) => (
                    <td key={j}>{v}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p>No matching rows.</p>
      )}
      {pager}
    </article>
  );
}
function Sheet({ page }: { page: Page }) {
  return (
    <img
      alt={page.description}
      width={page.width}
      height={page.height}
      src={"data:image/svg+xml;charset=utf-8," + encodeURIComponent(page.svg)}
    />
  );
}
function Gallery({
  pages,
  index,
  move,
}: {
  pages: Page[];
  index: number;
  move: (n: number) => void;
}) {
  const [present, setPresent] = useState(false);
  const [stack, setStack] = useState(false);
  const page = pages[index];
  const nav = (
    <div className="report-row report-nav">
      <button
        aria-label="Previous sheet"
        disabled={!index}
        onClick={() => move(index - 1)}
      >
        <ChevronLeft />
      </button>
      <span aria-live="polite">
        {index + 1} / {pages.length} · {page.label}
      </span>
      <button
        aria-label="Next sheet"
        disabled={index >= pages.length - 1}
        onClick={() => move(index + 1)}
      >
        <ChevronRight />
      </button>
    </div>
  );
  return (
    <article className="report-gallery">
      {pages.length > 1 && (
        <div className="report-row">
          {nav}
          <button aria-pressed={stack} onClick={() => setStack(!stack)}>
            All pages
          </button>
          <button onClick={() => setPresent(true)}>
            <Presentation size={16} />
            Present
          </button>
        </div>
      )}
      {(stack ? pages : [page]).map((v, i) => (
        <Sheet key={i} page={v} />
      ))}
      {present && (
        <Modal title="Presentation" close={() => setPresent(false)}>
          <div
            className="report-stage"
            data-focus
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
                e.preventDefault();
                move(
                  Math.max(
                    0,
                    Math.min(
                      pages.length - 1,
                      index + (e.key === "ArrowLeft" ? -1 : 1),
                    ),
                  ),
                );
              }
            }}
          >
            <Sheet page={page} />
            {nav}
          </div>
        </Modal>
      )}
    </article>
  );
}

export default function Reports() {
  const { all, library, view, update, today, prefs, reports } = useExplorer();
  const options = view.report ?? initialOptions;
  const { format, comparison, theme } = options;
  const [privacy, setPrivacy] = useState(defaultsPrivacy);
  const [templates, setTemplates] = useState(false);
  const [preview, setPreview] = useState(false);
  const [progress, setProgress] = useState("");
  const [error, setError] = useState("");
  const { filters } = view;
  const report = useMemo(
    () =>
      makeReport({
        all,
        games: library.games ?? [],
        filters,
        options,
        privacy,
        today,
        cutoff: library.exportedAt
          ? playDay(library.exportedAt, prefs)
          : undefined,
        weekStart: prefs.weekStart,
      }),
    [all, library, filters, options, privacy, today, prefs],
  );
  const { pages, issue } = useMemo(() => {
    try {
      return { pages: reportPages(report, options) };
    } catch (e) {
      return {
        pages: [],
        issue: e instanceof Error ? e.message : "Cannot render pages.",
      };
    }
  }, [report, options]);
  const index = Math.min(view.reportPage ?? 0, pages.length - 1);
  const page = pages[index];
  const table =
    report.tables.find((t) => t.title === view.reportTable) ?? report.tables[0];
  const data = format === "Report";
  const book = format === "Yearbook";
  const empty =
    !report.stats.plays &&
    !(
      data &&
      options.sections.includes("Collection") &&
      report.collection.length
    );
  function patch(change: Partial<Options>) {
    const next = { ...options, ...change };
    if (annual(next.format) && next.comparison === "Previous period")
      next.comparison = "Last year";
    const year =
      all.find((p) => !p.ignored && p.date <= today)?.date.slice(0, 4) ??
      today.slice(0, 4);
    const period =
      annual(next.format) && !/^\d{4}$/.test(filters.period)
        ? year
        : filters.period;
    setError("");
    update({ report: next, reportPage: 0, filters: { ...filters, period } });
  }
  async function download(task: () => void | Promise<void>) {
    setError("");
    setProgress("Preparing download…");
    try {
      await task();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not create download.");
    } finally {
      setProgress("");
    }
  }
  const move = (reportPage: number) => update({ reportPage });
  return (
    <div className="detail-stack reports">
      <article className="report-tools">
        <div className="report-row">
          <Switch
            name="Report format"
            options={formats}
            selected={format}
            set={(v) => patch({ format: v as Options["format"] })}
          />
          <button disabled={!reports} onClick={() => setTemplates(true)}>
            <Bookmark size={16} />
            Templates
          </button>
        </div>
        {!reports && <p>Saved templates unavailable. Reload to try again.</p>}
        <div className="report-row">
          <label>
            Theme{" "}
            <Select
              name="Report theme"
              choices={themes}
              value={theme}
              set={(v) => patch({ theme: v as Options["theme"] })}
            />
          </label>
          {(((data || book) && options.sections.includes("Summary")) ||
            format === "Wrapped") &&
            filters.period !== "All time" && (
              <label>
                Compare{" "}
                <Select
                  name="Compare"
                  choices={annual(format) ? ["Off", "Last year"] : comparisons}
                  value={
                    annual(format) && comparison !== "Off"
                      ? "Last year"
                      : comparison
                  }
                  set={(v) => patch({ comparison: v as Options["comparison"] })}
                />
              </label>
            )}
          {(data || book) && (
            <details>
              <summary>
                {book ? "Appendix" : "Sections"} · {options.sections.length}
              </summary>
              <div className="report-row">
                {sections.map((s) => {
                  const checked = options.sections.includes(s);
                  return (
                    <label key={s}>
                      <input
                        type="checkbox"
                        checked={checked}
                        disabled={checked && options.sections.length === 1}
                        onChange={() =>
                          patch({
                            sections: sections.filter((t) =>
                              t === s ? !checked : options.sections.includes(t),
                            ),
                          })
                        }
                      />
                      {s}
                    </label>
                  );
                })}
              </div>
            </details>
          )}
        </div>
        <div className="report-privacy">
          <div className="report-row">
            <strong>
              <ShieldCheck size={17} />
              Privacy
            </strong>
            <label>
              <input
                type="checkbox"
                checked={privacy.names}
                onChange={() =>
                  setPrivacy({ ...privacy, names: !privacy.names })
                }
              />
              Use player names
            </label>
            <label>
              <input
                type="checkbox"
                checked={privacy.locations}
                onChange={() =>
                  setPrivacy({ ...privacy, locations: !privacy.locations })
                }
              />
              Include locations in play log
            </label>
            <label>
              <input
                type="checkbox"
                checked={privacy.hideGames}
                onChange={() =>
                  setPrivacy({ ...privacy, hideGames: !privacy.hideGames })
                }
              />
              Hide game titles
            </label>
          </div>
          <p>
            {privacy.names ? "Player names" : "Player aliases"} ·{" "}
            {privacy.locations ? "Locations in play log" : "Locations hidden"} ·{" "}
            {privacy.hideGames ? "Game aliases" : "Game titles visible"} ·
            Notes, costs and photos always omitted.
          </p>
        </div>
      </article>
      {empty ? (
        <NoRows>No plays in this selection.</NoRows>
      ) : (
        <>
          <div className="report-row report-download">
            <div>
              <h2>
                {report.partial ? "Partial year · " : ""}
                {report.period}
              </h2>
              <p>
                {report.stats.plays}{" "}
                {report.stats.plays === 1 ? "play" : "plays"} ·{" "}
                {report.stats.games} primary{" "}
                {report.stats.games === 1 ? "game" : "games"} ·{" "}
                {report.stats.days} active{" "}
                {report.stats.days === 1 ? "day" : "days"}
              </p>
            </div>
            {data && (
              <>
                <button
                  disabled={!!progress}
                  onClick={() =>
                    download(() => dataDownload(report.tables, table))
                  }
                >
                  {table.title} CSV
                </button>
                <button
                  disabled={!!progress}
                  onClick={() => download(() => dataDownload(report.tables))}
                >
                  Excel
                </button>
              </>
            )}
            {page && (
              <>
                {data ? (
                  <button
                    aria-pressed={preview}
                    onClick={() => setPreview(!preview)}
                  >
                    PDF preview
                  </button>
                ) : (
                  (["SVG", "PNG"] as const).map((f) => (
                    <button
                      key={f}
                      disabled={!!progress}
                      onClick={() => download(() => picture(page, f))}
                    >
                      {pages.length > 1 ? "Page " : ""}
                      {f}
                    </button>
                  ))
                )}
                <button
                  className="primary"
                  disabled={!!progress}
                  onClick={() =>
                    download(() => pdf(pages, format, setProgress))
                  }
                >
                  <Download size={16} />
                  PDF
                </button>
              </>
            )}
          </div>
          {issue && <p role="alert">{issue}</p>}
          {progress && <p role="status">{progress}</p>}
          {error && <p role="alert">{error}</p>}
          {data && <DataTable table={table} report={report} />}
          {page && (!data || preview) && (
            <>
              <p>
                PDF includes all pages. Long labels may be shortened.
                {book
                  ? " The appendix includes up to 18 rows per section."
                  : ""}
              </p>
              <Gallery key={format} pages={pages} index={index} move={move} />
            </>
          )}
        </>
      )}
      {templates && (
        <Templates
          options={options}
          close={() => setTemplates(false)}
          load={(t) => {
            setPrivacy(defaultsPrivacy);
            setError("");
            update({
              filters: t.filters,
              report: t.options,
              reportPage: 0,
              reportTable: undefined,
            });
            setTemplates(false);
          }}
        />
      )}
    </div>
  );
}
