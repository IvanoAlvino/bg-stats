import { useState } from "react";
import {
  templatesSchema,
  type Options,
  type Template,
} from "@/domain/templates";
import { Modal } from "../workspace-dialogs";
import { useExplorer } from "../explorer/shared";

export function Templates({
  options,
  load,
  close,
}: {
  options: Options;
  load: (t: Template) => void;
  close: () => void;
}) {
  const { reports, storeReports, view, revision } = useExplorer();
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [remove, setRemove] = useState("");
  const templates = reports?.templates ?? [];
  const current = templates.find(
    (t) => t.name.toLowerCase() === name.trim().toLowerCase(),
  );
  async function save(rows: Template[]) {
    if (!reports || busy) return;
    setError("");
    const parsed = templatesSchema.safeParse(rows);
    if (!parsed.success) {
      setError(
        "Use a unique name of 1–56 characters. You can save up to 30 templates.",
      );
      return;
    }
    setBusy(true);
    try {
      if (!revision)
        storeReports({
          revision: reports.revision + 1,
          templates: parsed.data,
        });
      else {
        const response = await fetch("/api/reports", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            revision: reports.revision,
            libraryRevision: revision,
            templates: parsed.data,
          }),
        });
        if (!response.ok) {
          setError(
            response.status === 409
              ? "Templates or library changed. Reload before editing."
              : "Could not save templates. Check the selection and try again.",
          );
          return;
        }
        storeReports(await response.json());
      }
      setName("");
      setRemove("");
    } catch {
      setError("Save failed. Check your connection and reload.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <Modal
      title="Report templates"
      close={() => {
        if (!busy) close();
      }}
    >
      <p>
        Save the current format, sections, theme and filters. Loading a template
        restores default privacy settings.
      </p>
      {!revision && <p>Templates for this preview stay in this tab.</p>}
      <form
        className="report-row"
        onSubmit={(e) => {
          e.preventDefault();
          void save([
            ...templates.filter((t) => t !== current),
            { name, version: 1, options, filters: view.filters },
          ]);
        }}
      >
        <input
          aria-label="Template name"
          placeholder="Template name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={56}
          required
          disabled={busy}
        />
        <button className="primary" disabled={!name.trim() || busy}>
          {current ? "Replace template" : "Save template"}
        </button>
      </form>
      {error && <p role="alert">{error}</p>}
      {templates.map((t) => (
        <div key={t.name} className="report-template report-row">
          <div>
            <b>{t.name}</b>
            <small>
              {t.options.format} · {t.filters.period} · {t.options.theme}
            </small>
          </div>
          <button disabled={busy} onClick={() => load(t)}>
            Load
          </button>
          {remove === t.name ? (
            <>
              <button disabled={busy} onClick={() => setRemove("")}>
                Cancel
              </button>
              <button
                disabled={busy}
                onClick={() => save(templates.filter((v) => v !== t))}
              >
                Confirm delete
              </button>
            </>
          ) : (
            <button disabled={busy} onClick={() => setRemove(t.name)}>
              Delete
            </button>
          )}
        </div>
      ))}
    </Modal>
  );
}
