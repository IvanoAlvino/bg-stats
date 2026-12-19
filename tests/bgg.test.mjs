import test from "node:test";
import assert from "node:assert/strict";
import { lookup, lookupMany, hotList } from "../src/server/bgg/provider.ts";
import { retryDelay, access } from "../src/server/bgg/cache.ts";
import { config, xml, response } from "./catalog-fixture.mjs";

test("disabled, missing credentials and nonnumeric targets never reach transport", async () => {
  let calls = 0;
  const transport = async () => {
    calls++;
    return response();
  };
  for (const a of [
    access({}),
    access({ BGG_API_TOKEN: "synthetic" }),
    access({ BGG_ENABLED: "true" }),
    access({ BGG_ENABLED: "1", BGG_API_TOKEN: "synthetic" }),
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
  assert.equal((await lookupMany([], config, transport)).state, "unavailable");
  assert.equal(
    (await lookupMany([42, 42], config, transport)).state,
    "unavailable",
  );
  assert.equal(
    (
      await lookupMany(
        Array.from({ length: 21 }, (_, i) => i + 1),
        config,
        transport,
      )
    ).state,
    "unavailable",
  );
  assert.equal(calls, 0);
  assert.deepEqual(access({ BGG_ENABLED: "true", BGG_API_TOKEN: "t" }), {
    enabled: true,
    token: "t",
  });
});
test("one request carries up to 20 IDs and an absent ID has no entry", async () => {
  const urls = [];
  const second = xml
    .replace('id="42"', 'id="7"')
    .replace("Moon &amp; Sky", "Seven")
    .replace("7.5", "12");
  const body = xml.replace("</items>", "") + second.replace("<items>", "");
  const batch = await lookupMany([42, 7, 9], config, async (url) => {
    urls.push(url);
    return response(body);
  });
  assert.deepEqual(urls, [
    "https://boardgamegeek.com/xmlapi2/thing?id=42,7,9&stats=1",
  ]);
  assert.equal(batch.state, "ready");
  assert.equal(batch.entries.get(42).facts.name, "Moon & Sky");
  // One bad entry does not reject the other entries.
  assert.equal(batch.entries.get(7).state, "invalid");
  assert.equal(batch.entries.has(9), false);
  const twice = await lookupMany([42, 7], config, async () =>
    response(xml.replace("</items>", "") + xml.replace("<items>", "")),
  );
  assert.equal(twice.state, "invalid");
});
test("description, player count poll, families and expansions become plain facts", async () => {
  const extra = `<description>Build &amp;amp; trade.&amp;#10;&amp;#10;&amp;lt;b&amp;gt;Win&amp;mdash;or lose.   ${"x".repeat(5000)}</description>
<poll name="suggested_numplayers" totalvotes="30">
<results numplayers="1"><result value="Best" numvotes="0"/><result value="Recommended" numvotes="2"/><result value="Not Recommended" numvotes="20"/></results>
<results numplayers="2"><result value="Best" numvotes="5"/><result value="Recommended" numvotes="15"/><result value="Not Recommended" numvotes="3"/></results>
<results numplayers="3"><result value="Best" numvotes="20"/><result value="Recommended" numvotes="6"/><result value="Not Recommended" numvotes="1"/></results>
<results numplayers="3+"><result value="Best" numvotes="99"/></results>
</poll>
<poll name="language_dependence"><results><result level="1" value="Best" numvotes="50"/></results></poll>
<link type="boardgamefamily" id="5" value="Space"/>
<link type="boardgameexpansion" id="900" value="Moon: More"/>
<link type="boardgameexpansion" id="901" value="Base" inbound="true"/>
<link type="boardgamemechanic" id="1" value="Cooperative Game"/>`;
  const result = await lookup(42, config, async () =>
    response(xml.replace("<minplayers", extra + "<minplayers")),
  );
  assert.equal(result.state, "ready");
  const { facts } = result;
  assert.ok(
    facts.description.startsWith("Build & trade.\n\n<b>Win—or lose. xxx"),
  );
  assert.equal(facts.description.length, 4000);
  assert.deepEqual(facts.bestPlayers, [3]);
  assert.deepEqual(facts.recommendedPlayers, [2, 3]);
  assert.deepEqual(facts.families, ["Space"]);
  assert.deepEqual(facts.expansions, [{ id: 900, name: "Moon: More" }]);
  assert.deepEqual(facts.mechanics, ["Cooperative Game"]);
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
    response(xml + " ".repeat(4 * 1048576)),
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

test("the hot list is one fixed request and keeps only ID, position, name and year", async () => {
  const urls = [];
  const body = `<items termsofuse="x"><item id="9" rank="2"><thumbnail value="http://127.0.0.1/t.jpg"/><name value="Second"/><yearpublished value="2025"/></item>
<item id="8" rank="1"><name value=" First "/></item><item id="7" rank="3"/></items>`;
  const list = await hotList(config, async (url) => {
    urls.push(url);
    return response(body);
  });
  assert.deepEqual(urls, [
    "https://boardgamegeek.com/xmlapi2/hot?type=boardgame",
  ]);
  assert.deepEqual(list, {
    state: "ready",
    games: [
      { id: 8, position: 1, name: "First" },
      { id: 9, position: 2, name: "Second", year: 2025 },
    ],
  });
  let calls = 0;
  const off = await hotList(
    { enabled: false, token: "t" },
    async () => calls++,
  );
  assert.equal(off.state, "disabled");
  assert.equal(calls, 0);
  for (const bad of [
    body.replace('id="8"', 'id="9"'),
    body.replace('rank="1"', 'rank="x"'),
    "<html/>",
  ])
    assert.equal(
      (await hotList(config, async () => response(bad))).state,
      "invalid",
    );
  assert.equal(
    (await hotList(config, async () => new Response(null, { status: 401 })))
      .state,
    "authorization",
  );
});
