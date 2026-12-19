import { emptyFilters } from "../src/domain/workspace.ts";
import test from "node:test";
import assert from "node:assert/strict";

const origin = process.env.TEST_APP_ORIGIN;
test(
  "health and settings on a disposable stack",
  { skip: !origin },
  async () => {
    const get = (path) => fetch(origin + "/api/" + path);
    for (const health of ["live", "ready"]) {
      const r = await get("health/" + health);
      assert.equal(r.status, 200);
      assert.deepEqual(await r.json(), { status: health });
    }
    const read = async () => (await (await get("settings")).json()).theme;
    const set = (theme, from = origin, extra = {}) =>
      fetch(origin + "/api/settings", {
        method: "PUT",
        headers: {
          ...(from && { Origin: from }),
          "Content-Type": "application/json",
          ...extra,
        },
        body: JSON.stringify({ theme }),
      });
    const before = await read();
    const after = before === "light" ? "dark" : "light";
    assert.equal((await set(after, "https://outside.invalid")).status, 403);
    const url = new URL(origin);
    const wrongPort = new URL(origin);
    wrongPort.port = url.port === "4100" ? "4200" : "4100";
    const wrongScheme = new URL(origin);
    wrongScheme.protocol = url.protocol === "http:" ? "https:" : "http:";
    for (const other of [null, "null", wrongPort.origin, wrongScheme.origin]) {
      assert.equal((await set(after, other)).status, 403);
    }
    assert.equal(
      (
        await set(after, "http://outside.invalid", {
          "X-Forwarded-Host": "outside.invalid",
        })
      ).status,
      403,
    );
    assert.equal((await set("invalid")).status, 422);
    assert.equal(await read(), before);
    try {
      assert.equal((await set(after)).status, 200);
      assert.equal(await read(), after);
    } finally {
      assert.equal((await set(before)).status, 200);
    }
  },
);
test(
  "settings validate regional formats and retain named filters across partial updates",
  { skip: !origin },
  async () => {
    const url = origin + "/api/settings";
    const read = async () => await (await fetch(url)).json();
    const put = async (patch) =>
      fetch(url, {
        method: "PUT",
        headers: { "Content-Type": "application/json", Origin: origin },
        body: JSON.stringify(patch),
      });
    const before = await read();
    const savedFilters = [
      {
        name: "Sunday",
        sample: false,
        filters: { ...emptyFilters("Last 7 days"), minPlayers: 2 },
      },
    ];
    try {
      for (const patch of [
        {},
        { currency: "abc" },
        { timeZone: "invalid" },
        { savedFilters: [{ name: "empty" }] },
        { theme: "dark", extra: true },
      ])
        assert.equal((await put(patch)).status, 422);
      assert.deepEqual(await read(), before);
      const update = {
        weekStart: "Sunday",
        timeZone: "UTC",
        currency: "USD",
        savedFilters,
      };
      assert.equal((await put(update)).status, 200);
      assert.equal((await put({ collapsed: true })).status, 200);
      assert.deepEqual(await read(), { ...before, ...update, collapsed: true });
    } finally {
      assert.equal((await put(before)).status, 200);
    }
  },
);
