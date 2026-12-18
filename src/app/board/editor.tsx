import { useRef, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  Copy,
  Eye,
  EyeOff,
  GripVertical,
  Plus,
  RotateCcw,
  Settings2,
  Trash2,
  X,
} from "lucide-react";
import { Modal } from "../workspace-dialogs";
import { FilterDialog } from "../filter-dialog";
import { chips } from "@/domain/workspace";
import {
  addWidget,
  categories,
  columns,
  currentLayout,
  dashboardSchema,
  defaultLayout,
  moveWidget,
  removeWidget,
  sizes,
  titles,
  type DashboardData,
  type Layout,
  type Size,
  type Widget,
} from "@/domain/layout";
import type { BoardProps } from "./index";

const newId = () => Math.random().toString(36).slice(2, 12);
type Props = BoardProps & {
  initial: DashboardData;
  size: Size;
  save: (data: DashboardData) => Promise<boolean>;
  saving: boolean;
  error: string;
  close: () => void;
};
export function Editor({
  initial,
  size,
  save,
  saving,
  error,
  close,
  scope,
  items,
  prefs,
  years,
  today,
  all,
  filters,
}: Props) {
  const [draft, setDraft] = useState(initial);
  const [screen, setScreen] = useState(size);
  const [adding, setAdding] = useState(false);
  const [config, setConfig] = useState<string>();
  const [pinning, setPinning] = useState(false);
  const [notice, setNotice] = useState("");
  const drag = useRef<number | null>(null);
  const layout = currentLayout(draft);
  const order = layout[screen];
  const visible = layout.widgets.filter((w) => !w.hidden).length;
  const active = layout.widgets.find((w) => w.id === config);
  const result = dashboardSchema.safeParse(draft);
  function edit(next: Layout) {
    setDraft({
      ...draft,
      layouts: draft.layouts.map((l) => (l.id === layout.id ? next : l)),
    });
  }
  function patch(id: string, values: Partial<Widget>) {
    edit({
      ...layout,
      widgets: layout.widgets.map((w) =>
        w.id === id ? { ...w, ...values } : w,
      ),
    });
  }
  function create(duplicate: boolean) {
    const id = newId();
    const base = duplicate ? layout.name.slice(0, 32) + " copy" : "New layout";
    let name = base;
    for (
      let i = 2;
      draft.layouts.some((l) => l.name.toLowerCase() === name.toLowerCase());
      i++
    )
      name = base + " " + i;
    const next = duplicate ? { ...layout, id, name } : defaultLayout(id, name);
    setDraft({ ...draft, active: id, layouts: [...draft.layouts, next] });
  }
  function discard() {
    if (
      !saving &&
      (draft === initial ||
        window.confirm("Discard your unsaved dashboard changes?"))
    )
      close();
  }
  function move(from: number, to: number) {
    edit(moveWidget(layout, screen, from, to));
    setNotice("Moved widget to position " + (to + 1));
  }
  function removeLayout() {
    if (!window.confirm("Remove this layout when you save?")) return;
    const layouts = draft.layouts.filter((l) => l.id !== layout.id);
    setDraft({ ...draft, active: layouts[0].id, layouts });
  }
  return (
    <Modal title="Edit dashboard" close={discard}>
      <div className="layout-editor">
        <div className="editor-row layout-names">
          <label>
            Layout
            <select
              value={draft.active}
              onChange={(e) => setDraft({ ...draft, active: e.target.value })}
            >
              {draft.layouts.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Layout name
            <input
              maxLength={48}
              value={layout.name}
              onChange={(e) => edit({ ...layout, name: e.target.value })}
            />
          </label>
          <button
            onClick={() => create(false)}
            disabled={draft.layouts.length >= 12}
          >
            <Plus /> New
          </button>
          <button
            onClick={() => create(true)}
            disabled={draft.layouts.length >= 12}
          >
            <Copy /> Duplicate
          </button>
          <button
            className="icon"
            title="Delete layout"
            onClick={removeLayout}
            disabled={draft.layouts.length === 1}
          >
            <Trash2 />
          </button>
        </div>
        <div className="editor-row">
          <div className="tabs">
            {sizes.map((s) => (
              <button
                key={s}
                aria-pressed={screen === s}
                onClick={() => setScreen(s)}
              >
                {s[0].toUpperCase() + s.slice(1)}
              </button>
            ))}
          </div>
          <button
            className="link ml-auto"
            onClick={() => {
              if (
                window.confirm(
                  "Restore the default widgets and order for this layout on all screens?",
                )
              )
                edit(defaultLayout(layout.id, layout.name));
            }}
          >
            <RotateCcw /> Reset
          </button>
          <button
            className="primary"
            disabled={layout.widgets.length >= 32}
            onClick={() => setAdding(true)}
          >
            <Plus />
            Add widget
          </button>
        </div>
        <p>
          Drag rows or use the arrows. Order and width apply to this screen
          size. Visibility and filters apply to all sizes.
        </p>
        <div
          className="mini-grid"
          style={{
            gridTemplateColumns:
              "repeat(" + columns[screen] + ",minmax(0,1fr))",
          }}
          aria-label="Layout preview"
        >
          {order.map(({ id, span }, i) => {
            const w = layout.widgets.find((v) => v.id === id)!;
            return (
              !w.hidden && (
                <button
                  key={id}
                  style={{ gridColumn: "span " + span }}
                  title={w.title || titles[w.kind]}
                  onClick={() => setConfig(id)}
                >
                  {i + 1} · {w.title || titles[w.kind]}
                </button>
              )
            );
          })}
        </div>
        <span className="sr-only" aria-live="polite">
          {notice}
        </span>
        <div className="edit-list">
          {order.map(({ id, span }, index) => {
            const w = layout.widgets.find((v) => v.id === id)!;
            const name = w.title || titles[w.kind];
            const last = !w.hidden && visible === 1;
            return (
              <div
                key={id}
                className={"edit-widget" + (w.hidden ? " muted" : "")}
                draggable
                onDragStart={(e) => {
                  drag.current = index;
                  e.dataTransfer.setData("text/plain", id);
                }}
                onDragEnd={() => (drag.current = null)}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  if (drag.current !== null) move(drag.current, index);
                  drag.current = null;
                }}
              >
                <GripVertical className="grip" />
                <button className="edit-title" onClick={() => setConfig(id)}>
                  {index + 1} · {name}
                  {w.pin ? " · Pinned" : ""}
                </button>
                <div className="edit-actions">
                  <button
                    className="icon"
                    title={"Move " + name + " up"}
                    disabled={!index}
                    onClick={() => move(index, index - 1)}
                  >
                    <ArrowUp />
                  </button>
                  <button
                    className="icon"
                    title={"Move " + name + " down"}
                    disabled={index === order.length - 1}
                    onClick={() => move(index, index + 1)}
                  >
                    <ArrowDown />
                  </button>
                  <select
                    aria-label={"Width of " + name}
                    disabled={screen === "phone"}
                    value={span}
                    onChange={(e) =>
                      edit({
                        ...layout,
                        [screen]: order.map((v) =>
                          v.id === id
                            ? { ...v, span: Number(e.target.value) }
                            : v,
                        ),
                      })
                    }
                  >
                    {(screen === "desktop"
                      ? [3, 4, 5, 6, 7, 8, 9, 10, 11, 12]
                      : screen === "tablet"
                        ? [3, 4, 5, 6]
                        : [1]
                    ).map((n) => (
                      <option key={n} value={n}>
                        {n} / {columns[screen]}
                      </option>
                    ))}
                  </select>
                  <button
                    className="icon"
                    title={"Configure " + name}
                    onClick={() => setConfig(id)}
                  >
                    <Settings2 />
                  </button>
                  <button
                    className="icon"
                    disabled={last}
                    title={(w.hidden ? "Show " : "Hide ") + name}
                    onClick={() => patch(id, { hidden: !w.hidden })}
                  >
                    {w.hidden ? <EyeOff /> : <Eye />}
                  </button>
                  <button
                    className="icon"
                    disabled={last}
                    title={"Remove " + name}
                    onClick={() => edit(removeWidget(layout, id))}
                  >
                    <X />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
        <div className="actions">
          {!result.success && (
            <span role="alert">Give each layout a unique name.</span>
          )}
          {error && <span role="alert">{error}</span>}
          <button disabled={saving} onClick={discard}>
            Cancel
          </button>
          <button
            className="primary"
            disabled={saving || !result.success}
            onClick={async () => {
              if (result.success && (await save(result.data))) close();
            }}
          >
            {saving ? "Saving…" : "Save layout"}
          </button>
        </div>
      </div>
      {adding && (
        <Modal title="Add widget" close={() => setAdding(false)}>
          {Object.entries(categories).map(([group, kinds]) => (
            <div key={group} className="widget-options">
              <h3>{group}</h3>
              {kinds.map((k) => (
                <button
                  key={k}
                  onClick={() => {
                    const id = newId();
                    edit(addWidget(layout, k, id));
                    setAdding(false);
                    setConfig(id);
                  }}
                >
                  <Plus size={15} />
                  {titles[k]}
                </button>
              ))}
            </div>
          ))}
        </Modal>
      )}
      {active && (
        <Modal
          key={active.id}
          title="Configure widget"
          close={() => setConfig(undefined)}
        >
          <div className="widget-settings">
            <label>
              Widget title
              <input
                maxLength={48}
                value={active.title}
                placeholder={titles[active.kind]}
                onChange={(e) => patch(active.id, { title: e.target.value })}
              />
            </label>
            {["recent", "top", "strip", "people", "places", "goals"].includes(
              active.kind,
            ) && (
              <label>
                Number of entries
                <select
                  value={active.limit}
                  onChange={(e) =>
                    patch(active.id, { limit: Number(e.target.value) })
                  }
                >
                  {Array.from({ length: 12 }, (_, i) => (
                    <option key={i}>{i + 1}</option>
                  ))}
                </select>
              </label>
            )}
            {active.kind === "goals" ? (
              <p>Uses each challenge’s own dates and conditions.</p>
            ) : (
              <>
                <p>
                  {active.pin
                    ? [
                        "Pinned",
                        active.pin.period !== "All time"
                          ? active.pin.period
                          : "",
                        ...chips(active.pin, items, prefs).map((c) => c.label),
                      ]
                        .filter(Boolean)
                        .join(" · ")
                    : "Follows the dashboard filters."}
                </p>
                <button
                  className="filter-button"
                  onClick={() => setPinning(true)}
                >
                  Choose filters
                </button>
                {active.pin && (
                  <button
                    className="link ml-3"
                    onClick={() => patch(active.id, { pin: undefined })}
                  >
                    Unpin
                  </button>
                )}
              </>
            )}
          </div>
          <div className="actions">
            <button className="primary" onClick={() => setConfig(undefined)}>
              Done
            </button>
          </div>
          {pinning && (
            <FilterDialog
              widget={filters}
              prefs={prefs}
              items={items}
              years={years}
              today={today}
              plays={all}
              scope={scope}
              saving={false}
              save={async () => false}
              initial={active.pin ?? filters}
              close={() => setPinning(false)}
              apply={(pin) =>
                patch(active.id, {
                  pin:
                    pin.period === "All time" &&
                    !chips(pin, items, prefs).length
                      ? undefined
                      : pin,
                })
              }
            />
          )}
        </Modal>
      )}
    </Modal>
  );
}
