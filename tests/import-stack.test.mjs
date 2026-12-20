import { initialOptions } from "../src/domain/templates.ts";
import { emptyFilters } from "../src/domain/workspace.ts";
import { checkQueue } from "./catalog-stack.mjs";
import { initialDashboard } from "../src/domain/layout.ts";
import { createHash } from "node:crypto";
import test from "node:test";
import assert from "node:assert/strict";
import pg from "pg";
import { fixture } from "./backup.mjs";

// Only run against a fresh, disposable local database and matching app.
// The fault injection temporarily rejects new score rows.
const base = process.env.TEST_IMPORT_ORIGIN;
const connectionString = process.env.TEST_IMPORT_DATABASE_URL;
test(
  "full replacement, replay protection, concurrent confirmation and rollback",
  { skip: !base || !connectionString },
  async () => {
    assert.ok(["localhost", "127.0.0.1"].includes(new URL(base).hostname));
    assert.ok(
      ["localhost", "127.0.0.1"].includes(new URL(connectionString).hostname),
    );
    const sql = new pg.Client({ connectionString });
    await sql.connect();
    const one = async (statement) => (await sql.query(statement)).rows[0];
    const current = async () =>
      (await (await fetch(base + "/api/status")).json()).current;
    const post = (path, b, headers = {}) =>
      fetch(base + "/api/import/" + path, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Origin: base,
          ...headers,
        },
        body: JSON.stringify(b),
      });
    const review = async (b) => {
      const r = await post("preview", b);
      assert.equal(r.status, 200);
      return r.json();
    };
    const confirm = (b, token) =>
      post("confirm", b, {
        "X-Import-Token": token,
        "X-Confirm-Import": "replace",
      });
    try {
      assert.equal(
        await current(),
        null,
        "Use a fresh stack for import tests.",
      );
      assert.equal(
        (await one('SELECT revision FROM "LibraryState"')).revision,
        0,
      );
      const settings = await one('SELECT * FROM "Settings"');
      const a = fixture();
      const dashboard = initialDashboard();
      dashboard.data.layouts[0].name = "My library";
      const save = (value, origin = base) =>
        fetch(base + "/api/dashboard", {
          method: "PUT",
          headers: { "Content-Type": "application/json", Origin: origin },
          body: JSON.stringify({ sample: false, ...value }),
        });
      assert.equal(
        (await save(dashboard, "https://outside.invalid")).status,
        403,
      );
      assert.equal((await save({ ...dashboard, data: {} })).status, 422);
      const edits = await Promise.all([save(dashboard), save(dashboard)]);
      assert.deepEqual(edits.map((r) => r.status).sort(), [200, 409]);
      a.plays[0].comments = "Test note for detail view";
      a.plays[0].playImages = ["private-device-path.jpg"];
      const details = (revision) =>
        fetch(base + "/api/plays/" + a.plays[0].uuid + "?revision=" + revision);
      assert.equal(
        (await post("preview", a, { Origin: "https://other.invalid" })).status,
        403,
      );
      assert.equal((await post("preview", {})).status, 422);
      assert.equal((await post("confirm", a)).status, 400);
      const initial = await review(a);
      assert.equal(await current(), null);
      assert.equal((await one('SELECT COUNT(*)::int AS n FROM "Game"')).n, 0);
      // Check the preview token in this database before exercising replacement.
      const hash = createHash("sha256").update(initial.token).digest("hex");
      const match = await sql.query(
        'SELECT 1 FROM "ImportPreview" WHERE "tokenHash"=$1',
        [hash],
      );
      assert.equal(match.rowCount, 1);
      const b = fixture();
      b.plays = [];
      b.userInfo.exportDate = "2023-02-01";
      assert.equal((await confirm(b, initial.token)).status, 409);
      assert.equal((await confirm(a, initial.token)).status, 200);
      assert.equal((await confirm(a, initial.token)).status, 409);
      // A picture for a player: checks of the request, then upload and read.
      const face = a.players[0].uuid;
      const picture = base + "/api/players/" + face + "/avatar";
      const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 16, 74, 70, 73, 70]);
      const put = (body, headers = {}, url = picture) =>
        fetch(url, {
          method: "PUT",
          body,
          headers: { "Content-Type": "image/jpeg", Origin: base, ...headers },
        });
      assert.equal((await fetch(picture)).status, 404);
      assert.equal(
        (await put(jpeg, { Origin: "https://outside.invalid" })).status,
        403,
      );
      assert.equal(
        (await put(jpeg, { "Content-Type": "image/png" })).status,
        415,
      );
      assert.equal((await put(new Uint8Array(262145))).status, 413);
      assert.equal((await put(new Uint8Array([1, 2, 3, 4]))).status, 422);
      assert.equal(
        (await put(jpeg, {}, picture.replace(face, crypto.randomUUID())))
          .status,
        404,
      );
      assert.equal((await fetch(base + "/api/players/x/avatar")).status, 400);
      const savedFace = await put(jpeg);
      assert.equal(savedFace.status, 200);
      const { avatar } = await savedFace.json();
      const shown = await fetch(picture + "?v=" + avatar);
      assert.equal(shown.headers.get("content-type"), "image/jpeg");
      assert.deepEqual(new Uint8Array(await shown.arrayBuffer()), jpeg);
      // A second upload replaces the picture and gives a new version.
      const webp = new TextEncoder().encode("RIFF\x04\0\0\0WEBPVP8 ");
      await new Promise((done) => setTimeout(done, 5));
      const replaced = await put(webp, { "Content-Type": "image/webp" });
      assert.equal(replaced.status, 200);
      const next = (await replaced.json()).avatar;
      assert.notEqual(next, avatar);
      const fresh = await fetch(picture + "?v=" + next);
      assert.equal(fresh.headers.get("content-type"), "image/webp");
      assert.deepEqual(new Uint8Array(await fresh.arrayBuffer()), webp);
      const report = {
        version: 1,
        name: "Favorites",
        options: initialOptions,
        filters: { ...emptyFilters("2025"), games: [a.games[0].uuid] },
      };
      const saveReports = (patch = {}, origin = base) =>
        fetch(base + "/api/reports", {
          method: "PUT",
          headers: { "Content-Type": "application/json", Origin: origin },
          body: JSON.stringify({
            libraryRevision: 1,
            revision: 0,
            templates: [report],
            ...patch,
          }),
        });
      assert.equal(
        (await saveReports({}, "https://other.invalid")).status,
        403,
      );
      assert.equal(
        (
          await saveReports({
            templates: [{ ...report, privacy: { names: true } }],
          })
        ).status,
        422,
      );
      const reportWrites = await Promise.all([saveReports(), saveReports()]);
      assert.deepEqual(reportWrites.map((r) => r.status).sort(), [200, 409]);
      const sessionEdits = (revision) =>
        fetch(base + "/api/sessions?revision=" + revision);
      const playUuid = a.plays[0].uuid;
      const corrected = (after, patch = {}, origin = base) =>
        fetch(base + "/api/sessions", {
          method: "PUT",
          headers: { "Content-Type": "application/json", Origin: origin },
          body: JSON.stringify({
            revision: 1,
            playUuid,
            before: null,
            after,
            ...patch,
          }),
        });
      const split = { action: "split", previousUuid: null };
      const exclude = { action: "exclude", previousUuid: null };
      assert.equal((await sessionEdits(0)).status, 400);
      assert.equal(
        (await corrected(split, {}, "https://outside.invalid")).status,
        403,
      );
      assert.equal(
        (await corrected({ action: "join", previousUuid: playUuid })).status,
        422,
      );
      assert.equal(
        (await corrected({ action: "join", previousUuid: a.games[0].uuid }))
          .status,
        409,
      );
      assert.equal(
        (await corrected(exclude, { playUuid: a.games[0].uuid })).status,
        409,
      );
      const concurrent = await Promise.all([
        corrected(split),
        corrected(split),
      ]);
      assert.deepEqual(concurrent.map((r) => r.status).sort(), [200, 409]);
      assert.equal((await corrected(exclude, { before: split })).status, 200);
      const sheets = (revision, game = 1) =>
        fetch(
          base + "/api/analytics/sheets?game=" + game + "&revision=" + revision,
        );
      assert.equal((await sheets(0)).status, 400);
      const breakdown = await sheets(1);
      assert.equal(breakdown.status, 200);
      assert.match(breakdown.headers.get("cache-control"), /no-store/);
      const results = await breakdown.json();
      assert.equal(
        results[0].rows[0].cells.find((c) => c.position === 0).value,
        "0",
      );
      assert.doesNotMatch(
        JSON.stringify(results),
        /Test note for detail view|private-device-path/,
      );
      assert.deepEqual(await (await sheets(1, 5)).json(), []);
      const response = await details(1);
      assert.equal(response.status, 200);
      assert.match(response.headers.get("cache-control"), /no-store/);
      const extra = await response.json();
      assert.equal(extra.notes, a.plays[0].comments);
      assert.equal(
        extra.rows[0].cells.find((c) => c.position === 0).value,
        "0",
      );
      assert.equal(extra.photoCount, 1);
      assert.doesNotMatch(JSON.stringify(extra), /private-device-path/);
      assert.doesNotMatch(
        await (await fetch(base)).text(),
        /Test note for detail view|private-device-path/,
      );
      assert.deepEqual(
        await one(
          'SELECT "resultPosition",score::float FROM "ScoreCell" ORDER BY "resultPosition" LIMIT 1',
        ),
        { resultPosition: 0, score: 0 },
      );
      assert.equal((await one('SELECT "meId" FROM "LibraryState"')).meId, 3);
      assert.equal(
        (await one('SELECT price::float FROM "GameCopy" WHERE owned')).price,
        7.25,
      );
      const stale = await review(a);
      await sql.query(
        'UPDATE "ImportPreview" SET "expiresAt"=now()-interval \'1 hour\'',
      );
      assert.equal((await confirm(a, stale.token)).status, 409);
      const left = await review(a),
        right = await review(a);
      const catalog = (revision) =>
        fetch(base + "/api/bgg?revision=" + revision);
      const uuid = a.games[0].uuid;
      const edit = (id, change = {}, origin = base) =>
        fetch(base + "/api/bgg", {
          method: "PUT",
          headers: { "Content-Type": "application/json", Origin: origin },
          body: JSON.stringify({ revision: 1, uuid, id, ...change }),
        });
      const record = async (response) =>
        (await response.json()).records.find((r) => r.uuid === uuid);
      assert.equal((await edit(42, {}, "https://outside.invalid")).status, 403);
      assert.equal((await edit(0)).status, 422);
      assert.equal((await edit("http://localhost/")).status, 422);
      assert.equal((await edit(42, { uuid: a.players[0].uuid })).status, 409);
      assert.equal((await edit(42, { note: "private" })).status, 422);
      assert.equal((await record(await edit(null))).manual, true);
      assert.equal((await record(await edit("reset"))).manual, false);
      assert.equal((await record(await edit(42))).id, 42);
      assert.equal((await edit(43, { uuid: a.games[1].uuid })).status, 200);
      assert.equal(
        (
          await fetch(base + "/api/bgg/refresh", {
            method: "POST",
            headers: { "Content-Type": "application/json", Origin: base },
            body: JSON.stringify({ revision: 1 }),
          })
        ).status,
        503,
      );
      const outcomes = await checkQueue(connectionString, () =>
        Promise.all([confirm(a, left.token), confirm(a, right.token)]),
      );
      assert.deepEqual(outcomes.map((r) => r.status).sort(), [200, 409]);
      assert.equal((await current()).revision, 2);
      assert.equal(
        (await one('SELECT COUNT(*)::int AS n FROM "PlayResult"')).n,
        2,
      );
      const different = fixture();
      different.games[0].name = "Changed";
      const fault = await review(different);
      await sql.query(
        'ALTER TABLE "ScoreCell" ADD CONSTRAINT test_fail_insert CHECK (false) NOT VALID',
      );
      try {
        assert.equal((await confirm(different, fault.token)).status, 503);
        assert.equal((await current()).revision, 2);
        assert.equal(
          (await one('SELECT name FROM "Game" WHERE id=1')).name,
          "Moon garden",
        );
        assert.equal(
          (await one('SELECT COUNT(*)::int AS n FROM "ScoreCell"')).n,
          2,
        );
      } finally {
        await sql.query(
          'ALTER TABLE "ScoreCell" DROP CONSTRAINT test_fail_insert',
        );
      }
      const last = await review(b);
      assert.equal(last.older, true);
      assert.equal(last.removed.plays, 1);
      assert.equal((await confirm(b, last.token)).status, 200);
      for (const table of [
        "Play",
        "PlayResult",
        "ExpansionUse",
        "ScoreSheet",
        "ScoreRow",
        "ScoreCell",
      ]) {
        assert.equal(
          (await one(`SELECT COUNT(*)::int AS n FROM "${table}"`)).n,
          0,
        );
      }
      assert.deepEqual(await one('SELECT * FROM "Settings"'), settings);
      assert.equal((await current()).revision, 3);
      // The picture stays after two more full replacements of the library.
      assert.equal((await fetch(picture)).status, 200);
      assert.equal((await fetch(picture, { method: "DELETE" })).status, 403);
      assert.equal(
        (await fetch(picture, { method: "DELETE", headers: { Origin: base } }))
          .status,
        200,
      );
      assert.equal((await fetch(picture)).status, 404);
      assert.equal((await details(1)).status, 409);
      assert.equal((await sheets(1)).status, 409);
      assert.equal((await details(3)).status, 404);
      assert.equal((await catalog(1)).status, 409);
      assert.equal((await edit(77)).status, 409);
      const retained = await catalog(3);
      assert.match(retained.headers.get("cache-control"), /no-store/);
      assert.deepEqual(await record(retained), {
        uuid,
        manual: true,
        id: 42,
        state: "disabled",
      });
      assert.equal((await sessionEdits(1)).status, 409);
      assert.equal((await corrected(null, { before: exclude })).status, 409);
      const orphaned = await sessionEdits(3);
      assert.match(orphaned.headers.get("cache-control"), /no-store/);
      assert.deepEqual(await orphaned.json(), [{ playUuid, ...exclude }]);
      assert.equal(
        (await corrected(split, { before: exclude, revision: 3 })).status,
        409,
      );
      assert.equal(
        (await corrected(null, { before: exclude, revision: 3 })).status,
        200,
      );
      assert.deepEqual(await (await sessionEdits(3)).json(), []);
      assert.equal(
        (await saveReports({ revision: 1, templates: [] })).status,
        409,
      );
      assert.deepEqual(
        await one('SELECT revision,templates FROM "ReportState" WHERE id=1'),
        { revision: 1, templates: [report] },
      );
      assert.equal(
        (await saveReports({ revision: 1, libraryRevision: 3, templates: [] }))
          .status,
        200,
      );
      const saved = await one(
        'SELECT revision,data FROM "DashboardState" WHERE id=2',
      );
      assert.equal(saved.revision, 1);
      assert.deepEqual(saved.data, dashboard.data);
    } finally {
      await sql.end();
    }
  },
);
