"use client";
import { useEffect, useRef, useState } from "react";
import { FileJson, Database, ArrowLeft, Check, X } from "lucide-react";
import type { Summary, Review, LastImport } from "@/domain/import";
import { localExplorer } from "@/domain/explorer";
import { normalize } from "@/domain/import";
import { preview, type Library } from "@/domain/preview";
import { useSheetDrag } from "./ui/modal";

import {
  timestamp,
  dateText,
  numberText,
  type Preferences,
} from "@/domain/workspace";
const labels = {
  games: "Games",
  copies: "Copies",
  players: "Players",
  locations: "Locations",
  plays: "Plays",
  results: "Player results",
  expansions: "Expansion uses",
  sheets: "Score sheets",
};
function SummaryPanel({
  prefs,
  summary: s,
  previous,
}: {
  prefs: Preferences;
  summary: Summary;
  previous?: Summary;
}) {
  const coverage = [
    ["Plays with duration", s.withDuration, s.active],
    ["Plays with location", s.withLocation, s.active],
    ["Numeric player scores", s.withScores, s.counts.results],
    ["Owned copies with price", s.priced, s.owned],
  ] as const;
  return (
    <>
      <p>
        BG Stats {s.version || "· unknown version"} ·{" "}
        {s.exportedAt ? timestamp(s.exportedAt, prefs) : "Unknown export date"}
      </p>
      <table className="counts">
        <thead>
          <tr>
            <th>Records</th>
            {previous && <th>Saved</th>}
            <th>{previous ? "Incoming" : "Total"}</th>
          </tr>
        </thead>
        <tbody>
          {(Object.keys(labels) as Array<keyof typeof labels>).map((k) => (
            <tr key={k}>
              <th scope="row">{labels[k]}</th>
              {previous && <td>{numberText(previous.counts[k], prefs)}</td>}
              <td>{numberText(s.counts[k], prefs)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p>
        {numberText(s.active, prefs)} active {s.active === 1 ? "play" : "plays"}
        {s.first &&
          (s.first === s.last
            ? ` · ${dateText(s.first, prefs)}`
            : ` · ${dateText(s.first, prefs)} – ${dateText(s.last!, prefs)}`)}
      </p>
      <h3>Data quality</h3>
      <div className="coverage">
        {coverage.map(([label, known, total]) => (
          <div key={label}>
            <span>{label}</span>
            <strong>
              {total
                ? `${numberText(known, prefs)} / ${numberText(total, prefs)}`
                : "—"}
            </strong>
            <progress value={known} max={total || 1} aria-label={label} />
          </div>
        ))}
      </div>
      {s.warnings.length > 0 && (
        <ul className="warnings">
          {s.warnings.map((w) => (
            <li key={w.message}>
              {w.message} ({w.count})
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
export function ImportDialog({
  prefs,
  info,
  details,
  onClose,
  onLocal,
}: {
  prefs: Preferences;
  info: LastImport | null;
  details: boolean;
  onClose: () => void;
  onLocal: (lib: Library) => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const drag = useSheetDrag(() => !busy && onClose());
  const [pending, setPending] = useState<{ file: File; review: Review }>();
  const [busy, setBusy] = useState(false);
  const [local, setLocal] = useState(false);
  const [error, setError] = useState("");
  const [accepted, setAccepted] = useState(false);
  const [dragging, setDragging] = useState(false);
  useEffect(() => {
    ref.current?.showModal();
  }, []);
  const review = pending?.review;
  const previous = review?.current;
  const removed =
    review &&
    Object.entries(review.removed)
      .filter(([, n]) => n)
      .map(([k, n]) => `${n} ${k}`)
      .join(", ");
  const title = details
    ? "Last import"
    : review
      ? "Review backup"
      : "Open backup";
  async function processFile(file: File, token?: string) {
    setBusy(true);
    setError("");
    try {
      if (file.size > 32 * 1024 * 1024)
        throw Error("Choose a backup up to 32 MB.");
      if (local) {
        const text = await file.text();
        const raw = JSON.parse(text);
        // Legacy previews without stable identifiers only support the basic play list.
        onLocal(
          raw?.games?.[0]?.uuid && Array.isArray(raw.locations)
            ? localExplorer(normalize(text))
            : preview(text),
        );
        return;
      }
      const res = await fetch(
        token ? "/api/import/confirm" : "/api/import/preview",
        {
          method: "POST",
          body: file,
          headers: {
            "Content-Type": "application/json",
            ...(token
              ? { "X-Import-Token": token, "X-Confirm-Import": "replace" }
              : {}),
          },
        },
      );
      const body = await res.json();
      if (!res.ok) {
        if (res.status === 409) {
          setPending(undefined);
          setAccepted(false);
        }
        setError(body.error ?? "Unable to process backup.");
        return;
      }
      if (token) {
        // The offline copy is now old, so ask the server.
        window.location.assign("/?fresh");
        return;
      }
      setPending({ file, review: body });
      ref.current?.scrollTo(0, 0);
    } catch (e) {
      setError(
        local && e instanceof Error && !(e instanceof SyntaxError)
          ? e.message
          : local
            ? "Invalid JSON file."
            : token
              ? "Unable to verify the result. Reload to check the latest import."
              : "Could not read the backup. Check the file and server connection.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <dialog
      ref={ref}
      className="import-dialog"
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) onClose();
      }}
    >
      <div className="heading" {...drag}>
        <h2>{title}</h2>
        <button aria-label="Close" disabled={busy} onClick={onClose}>
          <X size={20} />
        </button>
      </div>
      {details && info ? (
        <>
          <p>
            Saved {timestamp(info.importedAt, prefs)} · {prefs.timeZone}
          </p>
          <SummaryPanel prefs={prefs} summary={info.summary} />
        </>
      ) : review && pending ? (
        <>
          <SummaryPanel
            prefs={prefs}
            summary={review.summary}
            previous={previous?.summary}
          />
          {review.older && (
            <p role="alert">This export is older than your saved backup.</p>
          )}
          {!review.summary.active && (
            <p role="alert">There are no active plays in this file.</p>
          )}
          {removed && (
            <p role="alert">
              Missing from this file and due to be removed · {removed}
            </p>
          )}
          <p>
            {previous
              ? "This replaces the entire imported library. Keep your previous JSON to restore it. Your theme will stay the same."
              : "Importing saves these records in PostgreSQL. Anyone who can reach the app can view the library."}
          </p>
          {(previous || !review.summary.active) && (
            <label className="consent">
              <input
                type="checkbox"
                checked={accepted}
                disabled={busy}
                onChange={(e) => setAccepted(e.target.checked)}
              />
              {previous
                ? "Replace my saved library with this backup."
                : "Import a library with no active plays."}
            </label>
          )}
          <div className="actions">
            <button
              className="link"
              disabled={busy}
              onClick={() => {
                setPending(undefined);
                setAccepted(false);
                setError("");
              }}
            >
              <ArrowLeft size={16} />
              Back
            </button>
            <button disabled={busy} onClick={onClose}>
              Cancel
            </button>
            <button
              className="primary"
              disabled={
                busy || ((!!previous || !review.summary.active) && !accepted)
              }
              onClick={() => processFile(pending.file, review.token)}
            >
              <Check size={16} />
              {busy
                ? "Saving…"
                : previous
                  ? "Replace library"
                  : "Confirm import"}
            </button>
          </div>
        </>
      ) : (
        <>
          <div className="tabs mt-4">
            {["Import to server", "Browser only"].map((label, i) => (
              <button
                key={label}
                disabled={busy}
                aria-pressed={local === !!i}
                onClick={() => {
                  setLocal(!!i);
                  setError("");
                }}
              >
                {label}
              </button>
            ))}
          </div>
          <p>
            {local
              ? "Preview plays in this tab. The file stays in your browser and clears on reload."
              : "Send your BG Stats JSON to this server for review. Confirm within 15 minutes to save it."}
          </p>
          <label
            className={dragging ? "drop dragging" : "drop"}
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragging(false);
              const f = e.dataTransfer.files[0];
              if (f && !busy) void processFile(f);
            }}
          >
            <FileJson size={28} />
            {busy ? "Reading…" : "Choose or drop JSON file"}
            <input
              type="file"
              className="sr-only"
              accept=".json,application/json"
              disabled={busy}
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void processFile(f);
                e.target.value = "";
              }}
            />
          </label>
          <p className="flex items-center gap-2 text-sm">
            <Database size={16} />
            {info
              ? `${numberText(info.summary.counts.plays, prefs)} plays saved · ${timestamp(info.importedAt, prefs)}`
              : "No saved library yet"}
          </p>
        </>
      )}
      {error && <p role="alert">{error}</p>}
    </dialog>
  );
}
