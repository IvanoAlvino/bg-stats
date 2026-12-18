import test from "node:test";
import assert from "node:assert/strict";
import { lookup } from "../src/server/bgg/provider.ts";
import { retryDelay, access } from "../src/server/bgg/cache.ts";
import { config, xml, response } from "./catalog-fixture.mjs";

test("unverified, disabled, missing credentials and nonnumeric targets never reach transport", async () => {
  let calls = 0;
  const transport = async () => {
    calls++;
    return response();
  };
  for (const a of [
    access,
    { ...config, verified: false },
    { ...config, enabled: false },
    { ...config, token: " " },
    { ...config, token: undefined },
  ]) {
    assert.equal((await lookup(42, a, transport)).state, "disabled");
  }
  for (const id of [
    null,
    0,
    -1,
    1.5,
    2147483648,
    "42",
    "http://127.0.0.1/",
    "https://user@192.168.1.1/",
  ]) {
    assert.equal((await lookup(id, config, transport)).state, "unavailable");
  }
  assert.equal(calls, 0);
});
test("one fixed public lookup carries no private payload and drops artwork and unrated values", async () => {
  const requests = [];
  const result = await lookup(42, config, async (url, init) => {
    requests.push({ url, init });
    return response();
  });
  assert.equal(requests.length, 1);
  const [{ url, init }] = requests;
  assert.equal(url, "https://boardgamegeek.com/xmlapi2/thing?id=42&stats=1");
  assert.equal(init.method, "GET");
  assert.equal(init.redirect, "error");
  assert.equal(init.credentials, "omit");
  assert.equal(init.body, undefined);
  assert.deepEqual(init.headers, {
    Accept: "application/xml",
    Authorization: "Bearer synthetic",
  });
  assert.equal(result.state, "ready");
  assert.equal(result.facts.name, "Moon & Sky");
  assert.equal(result.facts.minPlayers, 2);
  assert.deepEqual(result.facts.designers, ["Rae"]);
  assert.equal(result.facts.weight, 2.1);
  assert.equal(result.facts.rating, 7.5);
  assert.deepEqual(result.ranks, [{ category: "boardgame", rank: 107 }]);
  assert.doesNotMatch(JSON.stringify(result), /127\.0|image|synthetic/);
  const unrated = await lookup(42, config, async () =>
    response(xml.replace("7.5", "0.000")),
  );
  assert.equal(unrated.facts.rating, undefined);
});
test("lookup rejects redirects, oversized, malformed, mismatched and unsafe XML", async () => {
  for (const bad of [
    new Response(xml),
    new Response(null, {
      status: 302,
      headers: { location: "http://localhost/" },
    }),
    response("<items>"),
    response("<html/>"),
    response(xml.replace('id="42"', 'id="43"')),
    response(xml.replace("7.5", "12")),
    response(xml.replace('minplayers value="2"', "minplayers")),
    response('<!DOCTYPE items [<!ENTITY x SYSTEM "file:///ignored">]>' + xml),
    response(xml + " ".repeat(1048576)),
  ]) {
    assert.equal((await lookup(42, config, async () => bad)).state, "invalid");
  }
  assert.equal(
    (await lookup(42, config, async () => response("<items/>"))).state,
    "unavailable",
  );
});
test("distinguish permanent and retryable failures, honor retry guidance and bound attempts", async () => {
  const fetchStatus = (status, value = "60") =>
    lookup(
      42,
      config,
      async () =>
        new Response(null, { status, headers: { "Retry-After": value } }),
      0,
    );
  for (const [code, state] of [
    [401, "authorization"],
    [403, "authorization"],
    [404, "unavailable"],
    [202, "pending"],
    [429, "throttled"],
    [503, "offline"],
  ]) {
    assert.equal((await fetchStatus(code)).state, state);
  }
  assert.equal(retryDelay(await fetchStatus(429), 1), 60000);
  assert.equal(
    retryDelay(await fetchStatus(202, new Date(90000).toUTCString()), 1),
    90000,
  );
  const lost = await lookup(42, config, async () => {
    throw Error("Offline");
  });
  assert.equal(lost.state, "offline");
  assert.equal(
    retryDelay(lost, 1, () => 0),
    10000,
  );
  assert.equal(
    retryDelay(lost, 2, () => 0.5),
    21000,
  );
  assert.equal(retryDelay(lost, 3), null);
  assert.equal(retryDelay(await fetchStatus(403), 1), null);
});
