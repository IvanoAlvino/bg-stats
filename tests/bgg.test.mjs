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

import { zipSync, strToU8 } from "fflate";
import {
  parseCsv,
  parseRanks,
  unpackRanks,
  fileDate,
  validDay,
  InvalidRanks,
} from "../src/domain/rankings.ts";
import { coverUrl } from "../src/domain/catalog.ts";

const header =
  "id,name,yearpublished,rank,bayesaverage,average,usersrated,is_expansion,abstracts_rank,cgs_rank,childrensgames_rank,familygames_rank,partygames_rank,strategygames_rank,thematic_rank,wargames_rank";
const csv = [
  header,
  '224517,"Brass: Birmingham",2018,1,8.4,8.57,52000,0,,,,,,1,,',
  '13,"Catan, ""the"" game",1995,600,7.0,7.1,120000,0,,,,120,,,,',
  "999,Some Expansion,2020,0,0,7.9,40,1,,,,,,,,",
].join("\r\n");

test("rank file parser reads quoted names, CRLF, unranked rows and category ranks", () => {
  assert.deepEqual(parseCsv('a,"b,""c"""\n"x\ny",z\n'), [
    ["a", 'b,"c"'],
    ["x\ny", "z"],
  ]);
  const rows = parseRanks("\ufeff" + csv + "\r\n");
  assert.equal(rows.length, 3);
  assert.deepEqual(rows[0], {
    bggId: 224517,
    name: "Brass: Birmingham",
    year: 2018,
    rank: 1,
    average: 8.57,
    bayesAverage: 8.4,
    usersRated: 52000,
    expansion: false,
    categories: { strategygames: 1 },
  });
  assert.equal(rows[1].name, 'Catan, "the" game');
  assert.deepEqual(rows[1].categories, { familygames: 120 });
  assert.equal(rows[2].rank, undefined);
  assert.equal(rows[2].bayesAverage, undefined);
  assert.equal(rows[2].expansion, true);
});

test("rank file parser rejects files that are not BGG rank data", () => {
  for (const bad of [
    "",
    "id,name\n1,a",
    header + "\n1,a,2000,1,7,7,1,0",
    header + "\nx,a,2000,1,7,7,1,0,,,,,,,,",
    header + "\n1,a,2000,1,7,7,1,0,,,,,,,,\n1,b,2000,2,7,7,1,0,,,,,,,,",
    header + '\n1,"open,2000,1,7,7,1,0,,,,,,,,',
    header,
  ])
    assert.throws(
      () => parseRanks(bad),
      InvalidRanks,
      JSON.stringify(bad.slice(-30)),
    );
});

test("rank upload accepts the BGG zip with one csv, or the csv itself", () => {
  const one = zipSync({ "boardgames_ranks.csv": strToU8(csv) });
  assert.equal(parseRanks(unpackRanks(one)).length, 3);
  assert.equal(parseRanks(unpackRanks(strToU8(csv))).length, 3);
  const two = zipSync({ "a.csv": strToU8(csv), "b.csv": strToU8(csv) });
  assert.throws(() => unpackRanks(two), InvalidRanks);
  const none = zipSync({ "readme.txt": strToU8("x") });
  assert.throws(() => unpackRanks(none), InvalidRanks);
  const mac = zipSync({
    "boardgames_ranks.csv": strToU8(csv),
    "__MACOSX/._boardgames_ranks.csv": strToU8("junk"),
  });
  assert.equal(parseRanks(unpackRanks(mac)).length, 3);
  assert.throws(
    () => unpackRanks(new Uint8Array([0xff, 0xfe, 0x00])),
    InvalidRanks,
  );
});

test("the data date comes from the file name and must be a real day", () => {
  assert.equal(fileDate("boardgames_ranks_2026-12-18.zip"), "2026-12-18");
  assert.equal(fileDate("boardgames_ranks.zip"), undefined);
  assert.equal(fileDate("ranks_2026-02-30.csv"), undefined);
  assert.equal(validDay("2026-12-18"), "2026-12-18");
  assert.equal(validDay("18/12/2026"), undefined);
});

test("covers accept only HTTPS links to the BGG image host", () => {
  const good =
    "https://cf.geekdo-images.com/abc__thumb/img/x=/fit-in/200x150/pic123.jpg";
  assert.equal(coverUrl(good), good);
  for (const bad of [
    "http://cf.geekdo-images.com/a.jpg",
    "https://evil.example/a.jpg",
    "https://cf.geekdo-images.com.evil.example/a.jpg",
    "https://user:pw@cf.geekdo-images.com/a.jpg",
    "https://cf.geekdo-images.com:8443/a.jpg",
    "javascript:alert(1)",
    "file:///etc/passwd",
    "",
    42,
    null,
    "https://cf.geekdo-images.com/" + "a".repeat(2100),
  ])
    assert.equal(coverUrl(bad), undefined, String(bad).slice(0, 50));
});
