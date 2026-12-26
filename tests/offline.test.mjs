import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import vm from "node:vm";

const source = await readFile(
  new URL("../public/sw.js", import.meta.url),
  "utf8",
);
const origin = "https://atlas.test";
const absolute = (r) => new URL(typeof r === "string" ? r : r.url, origin).href;
const library = (version, status = 200) =>
  new Response(`<div class="shell" data-version="${version}">`, { status });

/** The worker with a fake cache and a fake network of address to response. */
function worker() {
  const stores = new Map();
  const net = { down: false, routes: {}, seen: [] };
  async function fetch(request) {
    const url = absolute(request);
    const at = url.replace(origin, "");
    net.seen.push(at);
    const route = net.routes[at];
    if (net.down || !route) throw new TypeError("Failed to fetch");
    return route();
  }
  class Store {
    items = new Map();
    async match(r) {
      return this.items.get(absolute(r))?.clone();
    }
    async put(r, response) {
      this.items.set(absolute(r), response);
    }
    async addAll(all) {
      const found = await Promise.all(all.map(fetch));
      if (found.some((r) => !r.ok)) throw new TypeError("Bad file");
      all.forEach((r, i) => this.items.set(absolute(r), found[i]));
    }
    async keys() {
      return [...this.items.keys()].map((url) => ({ url }));
    }
    async delete(r) {
      return this.items.delete(absolute(r));
    }
  }
  const caches = {
    async open(name) {
      if (!stores.has(name)) stores.set(name, new Store());
      return stores.get(name);
    },
    keys: async () => [...stores.keys()],
    delete: async (name) => stores.delete(name),
    async match(r) {
      for (const s of stores.values()) {
        const found = await s.match(r);
        if (found) return found;
      }
    },
  };
  const on = {};
  const self = {
    location: { origin },
    addEventListener: (type, listener) => (on[type] = listener),
    skipWaiting() {},
    clients: { claim: async () => {} },
  };
  vm.runInNewContext(source, {
    self,
    caches,
    fetch,
    URL,
    Response,
    AbortSignal,
    Error,
  });
  return {
    net,
    async send(data) {
      let answer, work;
      on.message({
        data,
        ports: [{ postMessage: (value) => (answer = value) }],
        waitUntil: (p) => (work = p),
      });
      await work;
      return answer;
    },
    /** The response, or undefined if the worker leaves it to the browser. */
    async get(path, more = {}) {
      let result;
      const waits = [];
      on.fetch({
        request: { method: "GET", mode: "cors", url: absolute(path), ...more },
        respondWith: (p) => (result = p),
        waitUntil: (p) => waits.push(p),
      });
      const response = await result;
      await Promise.all(waits);
      return response;
    },
    open(path = "/") {
      return this.get(path, { mode: "navigate" });
    },
    /** Puts a version of the app and the library on the server. */
    serve(version, { build = "b1", revision = 1, plays = [] } = {}) {
      const file = `/_next/static/${build}.js`;
      Object.assign(net.routes, {
        "/": () => library(version),
        "/?fresh": () => library(version),
        "/api/offline": () =>
          Response.json({
            version,
            build,
            revision,
            stamp: build + "-" + revision,
            files: [file],
          }),
        [file]: () => new Response(build),
        ["/api/offline/details?revision=" + revision]: () =>
          Response.json({ revision, plays }),
      });
    },
  };
}
const body = async (response) => (await response).text();

test("the first sync keeps the page and its files for use offline", async () => {
  const w = worker();
  w.serve("aa");
  assert.equal((await w.send({ type: "sync", version: "aa" })).state, "current");
  w.net.down = true;
  assert.match(await body(w.open()), /data-version="aa"/);
  assert.match(await body(w.open("/?fresh")), /data-version="aa"/);
  assert.equal(await body(w.get("/_next/static/b1.js")), "b1");
  assert.equal((await w.send({ type: "sync", version: "aa" })).state, "offline");
});

test("the page downloads again only when the version changes", async () => {
  const w = worker();
  w.serve("aa");
  await w.send({ type: "sync", version: "aa" });
  w.net.seen.length = 0;
  await w.send({ type: "sync", version: "aa" });
  assert.deepEqual(w.net.seen, ["/api/offline"]);
  w.serve("bb", { revision: 2 });
  const answer = await w.send({ type: "sync", version: "aa" });
  assert.equal(answer.state, "changed");
  assert.equal(answer.revision, 2);
  assert.match(await body(w.open()), /data-version="bb"/);
});

test("an error page, a login page or a failed file keeps the old copy", async () => {
  const w = worker();
  w.serve("aa");
  await w.send({ type: "sync", version: "aa" });
  const bad = [
    { "/": () => new Response("Library unavailable") },
    { "/": () => library("bb", 500) },
    {
      "/": () => Object.defineProperty(library("bb"), "redirected", { value: true }),
    },
    { "/_next/static/b2.js": () => new Response("", { status: 404 }) },
  ];
  for (const routes of bad) {
    w.serve("bb", { build: "b2" });
    Object.assign(w.net.routes, routes);
    const answer = await w.send({ type: "sync", version: "aa" });
    assert.equal(answer.state, "current");
    assert.equal(answer.version, undefined);
    assert.match(await body(w.open()), /data-version="aa"/);
  }
});

test("an open page keeps its files after a deployment until it reloads", async () => {
  const w = worker();
  w.serve("aa");
  await w.send({ type: "sync", version: "aa" });
  w.serve("bb", { build: "b2" });
  delete w.net.routes["/_next/static/b1.js"];
  await w.send({ type: "sync", version: "aa" });
  assert.equal(await body(w.get("/_next/static/b1.js")), "b1");
  await w.send({ type: "sync", version: "bb" });
  await assert.rejects(w.get("/_next/static/b1.js"));
  assert.equal(await body(w.get("/_next/static/b2.js")), "b2");
});

test("notes and score sheets work offline for their own revision", async () => {
  const w = worker();
  const rows = [{ label: "Total" }];
  w.serve("aa", {
    plays: [
      { uuid: "p1", game: 7, ignored: false, extras: { notes: "Good", rows } },
      { uuid: "p2", game: 7, ignored: true, extras: { rows } },
      { uuid: "p3", game: 7, ignored: false, extras: {} },
    ],
  });
  await w.send({ type: "sync", version: "aa" });
  w.net.down = true;
  const json = async (path) => (await w.get(path)).json();
  assert.equal((await json("/api/plays/p1?revision=1")).notes, "Good");
  assert.deepEqual(await json("/api/analytics/sheets?game=7&revision=1"), [
    { uuid: "p1", rows },
  ]);
  await assert.rejects(w.get("/api/plays/p1?revision=2"));
  await assert.rejects(w.get("/api/plays/other?revision=1"));
});

test("covers stay after the first view, but not without a copy", async () => {
  const w = worker();
  const cover = "https://cf.geekdo-images.com/a.jpg";
  w.serve("aa");
  w.net.routes[cover] = () => new Response("cover");
  const view = () => w.get(cover, { destination: "image" });
  await view();
  w.net.down = true;
  await assert.rejects(view());
  w.net.down = false;
  await w.send({ type: "sync", version: "aa" });
  await view();
  w.net.down = true;
  assert.equal(await body(view()), "cover");
  await w.send({ type: "clear" });
  await assert.rejects(view());
  await assert.rejects(w.open());
});

test("changes and live data always go to the server", async () => {
  const w = worker();
  assert.equal(await w.get("/api/settings", { method: "PUT" }), undefined);
  for (const path of ["/api/bgg?revision=1", "/api/status", "/api/covers"])
    assert.equal(await w.get(path), undefined);
});

test("the browser sends the login cookie when it gets the manifest", async () => {
  const layout = await readFile(
    new URL("../src/app/layout.tsx", import.meta.url),
    "utf8",
  );
  const link = /<link[^>]*rel="manifest"[^>]*>/.exec(layout)?.[0] ?? "";
  assert.match(link, /href="\/manifest\.webmanifest"/);
  assert.match(link, /crossOrigin="use-credentials"/);
});

const app = process.env.TEST_APP_ORIGIN;
test("the server gives one version for the page and the check", { skip: !app }, async () => {
  const check = async () => (await fetch(app + "/api/offline")).json();
  const page = async () =>
    /data-version="([0-9a-f]+)"/.exec(await (await fetch(app)).text())?.[1];
  const first = await check();
  assert.equal(await page(), first.version);
  assert.ok(first.files.some((f) => f.endsWith(".js")));
  for (const file of first.files)
    assert.equal((await fetch(app + file)).status, 200, file);
  const { clock } = await (await fetch(app + "/api/settings")).json();
  const set = (value) =>
    fetch(app + "/api/settings", {
      method: "PUT",
      headers: { Origin: app, "Content-Type": "application/json" },
      body: JSON.stringify({ clock: value }),
    });
  await set(clock === "24h" ? "12h" : "24h");
  assert.notEqual((await check()).version, first.version);
  assert.equal(await page(), (await check()).version);
  await set(clock);
  assert.equal((await check()).version, first.version);
  const manifest = await (await fetch(app + "/manifest.webmanifest")).json();
  for (const { src } of manifest.icons)
    assert.equal((await fetch(app + src)).status, 200);
  assert.match(
    (await fetch(app + "/sw.js")).headers.get("content-type"),
    /javascript/,
  );
});
