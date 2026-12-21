/** The only host that the cover route reads from. */
export const coverHost = "cf.geekdo-images.com";
/** The largest cover that the route sends on, in bytes. */
export const coverLimit = 2 * 1024 * 1024;
const coverTypes = ["image/jpeg", "image/png", "image/webp", "image/gif"];

/** The address of a BGG cover, or null for any other address. */
export function coverSource(src: string | null) {
  if (!src || src.length > 2048) return null;
  try {
    const url = new URL(src);
    return url.protocol === "https:" &&
      url.hostname === coverHost &&
      !url.port &&
      !url.username &&
      !url.password
      ? url
      : null;
  } catch {
    return null;
  }
}
/** The address that loads a cover through this server. */
export const coverUrl = (src: string) =>
  "/api/covers?src=" + encodeURIComponent(src);

/**
 * The bytes and the type of a cover reply, or null when the reply is not a
 * picture or is too large.
 */
export async function coverBytes(response: Response) {
  const type = response.headers.get("content-type")?.split(";")[0].trim();
  if (!response.ok || !type || !coverTypes.includes(type)) return null;
  if (Number(response.headers.get("content-length") ?? 0) > coverLimit)
    return null;
  const reader = response.body?.getReader();
  if (!reader) return null;
  const parts: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > coverLimit) {
      await reader.cancel();
      return null;
    }
    parts.push(value);
  }
  const bytes = new Uint8Array(size);
  let at = 0;
  for (const part of parts) {
    bytes.set(part, at);
    at += part.length;
  }
  return { bytes, type };
}
