import { strToU8, zipSync } from "fflate";
import { clean, type Cell, type Table } from "./report.ts";

export function xml(text: string) {
  return clean(text)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}
// Preserve numeric deltas. Treat every string as untrusted spreadsheet data,
// including a formula prefix hidden by whitespace or directional controls.
function csvCell(value: Cell) {
  if (typeof value === "number") return String(value);
  const text = clean(value);
  const guard = /^[\s\p{Cf}]*[=+@\-＝＋＠－]/u.test(text) ? "'" : "";
  return '"' + guard + text.replaceAll('"', '""') + '"';
}
export function csv(table: Table) {
  return (
    "\ufeff" +
    [table.columns, ...table.rows]
      .map((row) => row.map(csvCell).join(","))
      .join("\r\n") +
    "\r\n"
  );
}
const root = "http://schemas.openxmlformats.org/";
const rel = root + "officeDocument/2006/relationships";
const spreadsheet = root + "spreadsheetml/2006/main";
const header = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
function relations(items: string[]) {
  return (
    '<Relationships xmlns="' +
    root +
    'package/2006/relationships">' +
    items
      .map(
        (target, i) =>
          '<Relationship Id="rId' +
          (i + 1) +
          '" Type="' +
          rel +
          "/" +
          (target.endsWith("workbook.xml") ? "officeDocument" : "worksheet") +
          '" Target="' +
          target +
          '"/>',
      )
      .join("") +
    "</Relationships>"
  );
}
function worksheet(t: Table) {
  const rows = [t.columns, ...t.rows];
  const cell = (value: Cell) => {
    if (typeof value === "number") return "<c><v>" + value + "</v></c>";
    if (value.length > 32767)
      throw Error("A cell exceeds the Excel limit. Choose CSV instead.");
    return (
      '<c t="inlineStr"><is><t>' +
      xml(value).replace(/_x([0-9a-f]{4})_/gi, "_x005F_x$1_") +
      "</t></is></c>"
    );
  };
  const widths = t.columns
    .map(
      (h, i) =>
        '<col min="' +
        (i + 1) +
        '" max="' +
        (i + 1) +
        '" width="' +
        Math.min(
          56,
          Math.max(
            14,
            h.length + 3,
            ...t.rows.slice(0, 200).map((r) => String(r[i]).length + 3),
          ),
        ) +
        '" customWidth="1"/>',
    )
    .join("");
  return (
    '<worksheet xmlns="' +
    spreadsheet +
    '"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" state="frozen"/></sheetView></sheetViews><cols>' +
    widths +
    "</cols><sheetData>" +
    rows.map((row) => "<row>" + row.map(cell).join("") + "</row>").join("") +
    '</sheetData><autoFilter ref="A1:' +
    String.fromCharCode(64 + t.columns.length) +
    rows.length +
    '"/></worksheet>'
  );
}
// A small, write-only OOXML workbook. Fixed sheet labels, no macros,
// formulas, hyperlinks, external relationships or shared metadata.
export function workbook(tables: Table[]) {
  const files: Record<string, Uint8Array> = {};
  const write = (path: string, data: string) => {
    files[path] = strToU8(header + data);
  };
  const paths = tables.map((_, i) => "worksheets/sheet" + (i + 1) + ".xml");
  const type = "application/vnd.openxmlformats-officedocument.spreadsheetml.";
  write(
    "[Content_Types].xml",
    '<Types xmlns="' +
      root +
      'package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="' +
      type +
      'sheet.main+xml"/>' +
      paths
        .map(
          (path) =>
            '<Override PartName="/xl/' +
            path +
            '" ContentType="' +
            type +
            'worksheet+xml"/>',
        )
        .join("") +
      "</Types>",
  );
  write("_rels/.rels", relations(["xl/workbook.xml"]));
  write("xl/_rels/workbook.xml.rels", relations(paths));
  write(
    "xl/workbook.xml",
    '<workbook xmlns="' +
      spreadsheet +
      '" xmlns:r="' +
      rel +
      '"><sheets>' +
      tables
        .map(
          (table, i) =>
            '<sheet name="' +
            xml(table.title) +
            '" sheetId="' +
            (i + 1) +
            '" r:id="rId' +
            (i + 1) +
            '"/>',
        )
        .join("") +
      "</sheets></workbook>",
  );
  tables.forEach((t, i) => write("xl/" + paths[i], worksheet(t)));
  return zipSync(files, { level: 4 });
}
