import { useEffect, useState } from "react";
import { coverSource, coverUrl } from "@/domain/covers";
import type { Report } from "@/domain/report";

// One request for each picture while the page is open.
const loaded = new Map<string, Promise<string | undefined>>();

function dataUrl(blob: Blob) {
  return new Promise<string>((done, fail) => {
    const reader = new FileReader();
    reader.onload = () => done(String(reader.result));
    reader.onerror = () => fail(reader.error);
    reader.readAsDataURL(blob);
  });
}
/** A picture as a data URL, or undefined when it cannot load. */
function load(pic: string) {
  let task = loaded.get(pic);
  if (!task) {
    // A BGG cover goes through this server, a player picture is local.
    const address = coverSource(pic) ? coverUrl(pic) : pic;
    task = fetch(address)
      .then((r) => (r.ok ? r.blob() : undefined))
      .then((b) => (b?.type.startsWith("image/") ? dataUrl(b) : undefined))
      .catch(() => undefined);
    loaded.set(pic, task);
  }
  return task;
}
/** The pictures that the pages of a report can show. */
export function reportPics(report: Report) {
  return [
    ...report.rank.slice(0, 5).map((g) => g.pic),
    ...report.players.slice(0, 6).map((p) => p.pic),
    ...(report.groups[0]?.pics ?? []),
  ].filter((p): p is string => !!p);
}
/**
 * The pictures of a report as data URLs. The map grows while pictures load;
 * a picture that cannot load stays out of it.
 */
export function usePictures(pics: string[]) {
  const key = [...new Set(pics)].sort().join("\n");
  const [images, setImages] = useState<ReadonlyMap<string, string>>(
    () => new Map(),
  );
  useEffect(() => {
    let live = true;
    const list = key ? key.split("\n") : [];
    void Promise.all(
      list.map(async (pic) => [pic, await load(pic)] as const),
    ).then((rows) => {
      if (!live) return;
      const next = new Map<string, string>();
      for (const [pic, href] of rows) if (href) next.set(pic, href);
      setImages(next);
    });
    return () => {
      live = false;
    };
  }, [key]);
  return images;
}
