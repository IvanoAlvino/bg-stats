import { InvalidBackup, maxBytes, normalize } from "@/domain/import";
import { sameOrigin } from "./origin";
import { hash, replace, review, StalePreview } from "./library";

import { reply } from "./reply";
export { reply };
export class Oversized extends Error {}
export async function readFile(request: Request, limit = maxBytes) {
  if (Number(request.headers.get("content-length")) > limit)
    throw new Oversized();
  const reader = request.body?.getReader();
  if (!reader) throw new InvalidBackup("Select a file.");
  let size = 0;
  const chunks: Uint8Array[] = [];
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > limit) {
      await reader.cancel();
      throw new Oversized();
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks, size);
}
export async function importFile(request: Request, confirm: boolean) {
  if (!sameOrigin(request)) return reply({ error: "Origin rejected." }, 403);
  if (request.headers.get("content-type")?.split(";")[0] !== "application/json")
    return reply({ error: "Expected a JSON backup." }, 415);
  const token = request.headers.get("x-import-token") ?? "";
  if (
    confirm &&
    (!/^[a-f0-9]{64}$/.test(token) ||
      request.headers.get("x-confirm-import") !== "replace")
  )
    return reply({ error: "Preview and confirm the backup first." }, 400);
  try {
    const bytes = await readFile(request);
    let text: string;
    try {
      text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    } catch {
      throw new InvalidBackup("Expected UTF-8 encoded JSON.");
    }
    const data = normalize(text);
    const digest = hash(bytes);
    if (!confirm) return reply(await review(data, digest));
    const saved = await replace(data, digest, token);
    if (saved) {
      try {
        const { refreshCatalog } = await import("./bgg/service");
        await refreshCatalog(saved.revision);
      } catch {
        /* A provider failure must not invalidate a committed import. */
      }
    }
    return reply(saved);
  } catch (e) {
    if (e instanceof InvalidBackup) return reply({ error: e.message }, 422);
    if (e instanceof Oversized)
      return reply({ error: "Choose a backup up to 32 MB." }, 413);
    if (e instanceof StalePreview)
      return reply(
        {
          error:
            "This preview expired, the file changed or someone imported another backup. Review it again.",
        },
        409,
      );
    return reply(
      {
        error:
          "Could not process this backup. Check database availability and retry.",
      },
      503,
    );
  }
}
