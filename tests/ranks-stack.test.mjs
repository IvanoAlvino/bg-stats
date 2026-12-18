import test from "node:test";
import assert from "node:assert/strict";
import pg from "pg";
import { zipSync, strToU8 } from "fflate";
import { fixture } from "./backup.mjs";

// Run only against a fresh, disposable local database and matching app:
// TEST_RANKS_ORIGIN=http://localhost:3000 TEST_RANKS_DATABASE_URL=postgresql://…
const base = process.env.TEST_RANKS_ORIGIN;
const connectionString = process.env.TEST_RANKS_DATABASE_URL;
const header =
  "id,name,yearpublished,rank,bayesaverage,average,usersrated,is_expansion,strategygames_rank";
const file = (rank) =>
  [
    header,
    `224517,"Brass: Birmingham",2018,${rank},8.4,8.57,52000,0,${rank}`,
    "13,Catan,1995,600,7.0,7.1,120000,0,",
  ].join("\n");

test(
  "rank upload replaces current data, grows library history and refuses older files",
  { skip: !base || !connectionString },
  async () => {
    for (const u of [base, connectionString])
      assert.ok(["localhost", "127.0.0.1"].includes(new URL(u).hostname));
    const sql = new pg.Client({ connectionString });
    await sql.connect();
    const one = async (q) => (await sql.query(q)).rows[0];
    const upload = (body, name, headers = {}) =>
      fetch(base + "/api/bgg/ranks", {
        method: "POST",
        headers: {
          "Content-Type": name.endsWith(".zip")
            ? "application/zip"
            : "text/csv",
          "X-File-Name": name,
          Origin: base,
          ...headers,
        },
        body,
      });
    try {
      // A library with one game linked to BGG ID 224517.
      const backup = fixture();
      backup.games[0].bggId = 224517;
      backup.games[0].urlThumb =
        "https://cf.geekdo-images.com/a__thumb/pic1.jpg";
      const post = (path, headers = {}) =>
        fetch(base + "/api/import/" + path, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Origin: base,
            ...headers,
          },
          body: JSON.stringify(backup),
        });
      const preview = await (await post("preview")).json();
      const saved = await post("confirm", {
        "X-Import-Token": preview.token,
        "X-Confirm-Import": "replace",
      });
      assert.equal(saved.status, 200);

      assert.equal(
        (await upload("x", "ranks.csv", { Origin: "http://evil.test" })).status,
        403,
      );
      assert.equal((await upload(file(3), "ranks.csv")).status, 400, "no date");
      const zip = zipSync({ "boardgames_ranks.csv": strToU8(file(3)) });
      const first = await upload(zip, "boardgames_ranks_2026-12-01.zip");
      assert.equal(first.status, 200);
      assert.deepEqual(
        { ...(await first.json()), uploadedAt: undefined },
        {
          observedOn: "2026-12-01",
          uploadedAt: undefined,
          rows: 2,
          fileName: "boardgames_ranks_2026-12-01.zip",
          matched: 1,
        },
      );
      const second = await upload(file(2), "ranks.csv", {
        "X-Data-Date": "2026-12-18",
      });
      assert.equal(second.status, 200);
      assert.equal(
        (await one('SELECT rank FROM "BggRanking" WHERE "bggId"=224517')).rank,
        2,
      );
      assert.equal(
        (await one('SELECT count(*)::int n FROM "BggRanking"')).n,
        2,
      );
      assert.equal(
        (await one('SELECT count(*)::int n FROM "BggRankHistory"')).n,
        2,
      );

      const older = await upload(file(9), "boardgames_ranks_2026-11-01.csv");
      assert.equal(older.status, 409);
      const broken = await upload(
        "id,name\n1,a",
        "boardgames_ranks_2026-12-19.csv",
      );
      assert.equal(broken.status, 422);
      assert.equal(
        (await one('SELECT rank FROM "BggRanking" WHERE "bggId"=224517')).rank,
        2,
      );
      assert.equal(
        (
          await one(
            'SELECT to_char("observedOn", \'YYYY-MM-DD\') d FROM "BggRankFile"',
          )
        ).d,
        "2026-12-18",
      );

      const status = await (await fetch(base + "/api/status")).json();
      const catalog = await (
        await fetch(base + "/api/bgg?revision=" + status.current.revision)
      ).json();
      assert.equal(catalog.rankFile.observedOn, "2026-12-18");
      const record = catalog.records.find((r) => r.id === 224517);
      assert.equal(record.community.rank, 2);
      assert.deepEqual(record.community.categories, { strategygames: 2 });
      assert.deepEqual(
        record.community.history.map((h) => [h.observedOn, h.rank]),
        [
          ["2026-12-01", 3],
          ["2026-12-18", 2],
        ],
      );
    } finally {
      await sql.end();
    }
  },
);
