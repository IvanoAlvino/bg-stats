// The service worker. It keeps one copy of the page, with the library in it,
// and all that the page needs without a connection. The page starts each
// update with a "sync" message. See docs/DEPLOYMENT.md.
const PAGE = "atlas-page-1";
const FILES = "atlas-files-1";
const DETAILS = "atlas-details-1";
const IMAGES = "atlas-images-1";
const keep = [PAGE, FILES, DETAILS, IMAGES];
const imageLimit = 400;
const covers = "https://cf.geekdo-images.com";
const any = { ignoreVary: true };

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) =>
  event.waitUntil(
    (async () => {
      for (const name of await caches.keys())
        if (name.startsWith("atlas-") && !keep.includes(name))
          await caches.delete(name);
      await self.clients.claim();
    })(),
  ),
);

const versionOf = (html) => /data-version="([0-9a-f]+)"/.exec(html)?.[1];
async function savedPage() {
  return (await caches.open(PAGE)).match("/", any);
}

async function manifest() {
  const response = await fetch("/api/offline", {
    cache: "no-store",
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) throw Error("Unavailable");
  return response.json();
}

// The files come first and the page is last, so a copy is always complete.
// Only a page with a version is good: an error page or a login page has none.
async function savePage(files) {
  const response = await fetch("/", { cache: "no-store" });
  if (!response.ok || response.redirected) throw Error("Unavailable");
  const copy = response.clone();
  if (!versionOf(await response.text())) throw Error("Not the library");
  const store = await caches.open(FILES);
  const missing = [];
  for (const file of files) if (!(await store.match(file))) missing.push(file);
  await store.addAll(missing);
  await (await caches.open(PAGE)).put("/", copy);
}

async function saveDetails({ revision, stamp }) {
  const store = await caches.open(DETAILS);
  const key = "/api/offline/details?stamp=" + encodeURIComponent(stamp);
  if (revision && !(await store.match(key, any))) {
    const response = await fetch("/api/offline/details?revision=" + revision, {
      cache: "no-store",
    });
    if (!response.ok) return;
    await store.put(key, response);
  }
  for (const old of await store.keys())
    if (!old.url.endsWith(key)) await store.delete(old);
}

async function dropFiles(files) {
  const store = await caches.open(FILES);
  for (const request of await store.keys())
    if (!files.includes(new URL(request.url).pathname))
      await store.delete(request);
}

async function sync(version, answer) {
  let latest;
  try {
    latest = await manifest();
    const page = await savedPage();
    if (!page || versionOf(await page.text()) !== latest.version)
      await savePage(latest.files);
  } catch {
    // With an answer from the server, only the download failed: try later.
    answer({ state: latest ? "current" : "offline" });
    return;
  }
  const current = latest.version === version;
  answer({
    state: current ? "current" : "changed",
    version: latest.version,
    build: latest.build,
    revision: latest.revision,
  });
  try {
    await saveDetails(latest);
    // An older page that is still open can need its own files.
    if (current) await dropFiles(latest.files);
  } catch {
    // The next sync tries again.
  }
}

let queue = Promise.resolve();
self.addEventListener("message", (event) => {
  const { type, version } = event.data ?? {};
  const answer = (value) => event.ports[0]?.postMessage(value);
  if (type === "sync") queue = queue.then(() => sync(version, answer));
  else if (type === "clear")
    queue = queue.then(async () => {
      for (const name of keep) await caches.delete(name);
      answer({ state: "cleared" });
    });
  else return;
  // One failure must not stop the messages that follow.
  queue = queue.catch(() => answer({ state: "current" }));
  event.waitUntil(queue);
});

async function navigation(event, fresh) {
  if (!fresh) return (await savedPage()) ?? fetch(event.request);
  try {
    return await fetch(event.request);
  } catch (error) {
    const page = await savedPage();
    if (page) return page;
    throw error;
  }
}

async function file(request) {
  return (await caches.match(request, any)) ?? fetch(request);
}

async function image(event) {
  const store = await caches.open(IMAGES);
  const found = await store.match(event.request, any);
  if (found) return found;
  const response = await fetch(event.request);
  // The browser hides the status of an image from a different server. Without
  // a saved page the user does not want a copy, or the first copy is not ready.
  if (
    (response.ok || response.type === "opaque") &&
    (await savedPage())
  ) {
    const copy = response.clone();
    event.waitUntil(
      (async () => {
        await store.put(event.request, copy);
        const all = await store.keys();
        for (const old of all.slice(0, Math.max(0, all.length - imageLimit)))
          await store.delete(old);
      })().catch(() => {}),
    );
  }
  return response;
}

// Details do not change in one revision, so the copy is as good as the server.
async function details(request, url, pick) {
  const store = await caches.open(DETAILS);
  for (const key of await store.keys()) {
    const data = await (await store.match(key, any)).json();
    if (String(data.revision) !== url.searchParams.get("revision")) continue;
    const value = pick(data.plays);
    if (value) return Response.json(value);
  }
  return fetch(request);
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin === covers) {
    if (request.destination === "image") event.respondWith(image(event));
    return;
  }
  if (url.origin !== self.location.origin) return;
  const play = /^\/api\/plays\/([^/]+)$/.exec(url.pathname);
  if (request.mode === "navigate") {
    if (url.pathname === "/" && (!url.search || url.search === "?fresh"))
      event.respondWith(navigation(event, !!url.search));
  } else if (url.pathname.startsWith("/_next/static/"))
    event.respondWith(file(request));
  else if (
    /^\/api\/players\/[^/]+\/avatar$/.test(url.pathname) &&
    url.searchParams.has("v")
  )
    event.respondWith(image(event));
  else if (play)
    event.respondWith(
      details(
        request,
        url,
        (plays) =>
          plays.find((p) => p.uuid === decodeURIComponent(play[1]))?.extras,
      ),
    );
  else if (url.pathname === "/api/analytics/sheets")
    event.respondWith(
      details(request, url, (plays) =>
        plays
          .filter(
            (p) =>
              p.game === Number(url.searchParams.get("game")) &&
              !p.ignored &&
              p.extras.rows,
          )
          .map((p) => ({ uuid: p.uuid, rows: p.extras.rows })),
      ),
    );
});
