import type { Page } from "@/domain/report-pages";
import { csv, workbook } from "@/domain/spreadsheet";
import type { Table } from "@/domain/report";

function save(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "bg-stats-" + name;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
export function dataDownload(tables: Table[], table?: Table) {
  const rows = table ? [table] : tables;
  if (
    rows.reduce((n, t) => n + t.rows.length, 0) > 100000 ||
    JSON.stringify(rows).length > 16000000
  )
    throw Error(
      "Data download is too large. Narrow the period or select fewer sections.",
    );
  if (table)
    save(
      new Blob([csv(table)], { type: "text/csv;charset=utf-8" }),
      table.title.toLowerCase().replaceAll(" ", "-") + ".csv",
    );
  else
    save(
      new Blob([new Uint8Array(workbook(tables))], {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      }),
      "report.xlsx",
    );
}
const vector = (page: Page) =>
  new Blob([page.svg], { type: "image/svg+xml;charset=utf-8" });
async function raster(page: Page, type: string) {
  const url = URL.createObjectURL(vector(page));
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const canvas = document.createElement("canvas");
    canvas.width = page.width * 2;
    canvas.height = page.height * 2;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw Error("Drawing unavailable.");
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob(
        (b) => (b ? resolve(b) : reject(Error("Image unavailable."))),
        type,
        0.94,
      ),
    );
  } finally {
    URL.revokeObjectURL(url);
  }
}
export async function picture(page: Page, format: "PNG" | "SVG") {
  if (format === "SVG") save(vector(page), "page.svg");
  else save(await raster(page, "image/png"), "page.png");
}
export async function pdf(
  pages: Page[],
  name: string,
  progress: (label: string) => void,
) {
  const { PDFDocument } = await import("pdf-lib");
  const doc = await PDFDocument.create();
  doc.setTitle("BG Stats · " + name);
  for (const [i, page] of pages.entries()) {
    progress("Rendering " + (i + 1) + " of " + pages.length);
    const image = await doc.embedJpg(
      await (await raster(page, "image/jpeg")).arrayBuffer(),
    );
    const [width, height] = page.width > page.height ? [842, 595] : [595, 842];
    const scale = Math.min(width / page.width, height / page.height);
    const w = page.width * scale,
      h = page.height * scale;
    doc.addPage([width, height]).drawImage(image, {
      width: w,
      height: h,
      x: (width - w) / 2,
      y: (height - h) / 2,
    });
  }
  save(
    new Blob([new Uint8Array(await doc.save())], { type: "application/pdf" }),
    name.toLowerCase() + ".pdf",
  );
}
