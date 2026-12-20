# Player Avatar Pictures Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The owner can upload, replace and remove a picture for each player, and the app shows it as the avatar of the player.

**Architecture:** The browser crops and decreases the image to 256 × 256 px and sends the bytes to a route handler. The bytes are in a new PostgreSQL table `Avatar` with the player `uuid` as key and no relation to `Player`, so that an import does not delete them. The saved library gives each player an avatar version string, and one shared React component shows the picture or the letter.

**Tech Stack:** Next.js 16 route handlers, Prisma 7 on PostgreSQL, React 19, `node --test`.

**Spec:** `docs/superpowers/specs/2026-12-20-player-avatars-design.md`

## Global Constraints

- Read the applicable guide in `node_modules/next/dist/docs/` before you write route or component code (`AGENTS.md`). `params` of a route handler is a `Promise` (see `src/app/api/plays/[uuid]/route.ts`).
- No new dependencies. No image processing on the server. No new volume.
- `Avatar` has no foreign key to `Player`. The import code in `src/server/library.ts` must not delete `Avatar` rows.
- Routes that write call `sameOrigin(request)` from `src/server/origin.ts` first (403 if false).
- Accepted content types: `image/webp`, `image/jpeg`. Maximum body: 262144 bytes.
- Image URL: `/api/players/<uuid>/avatar?v=<version>`. This stays in the content security policy (`img-src 'self'`).
- Out of scope: locations, PDF reports, exports.
- Text for users and comments in code: short, simple English.
- Commit on a feature branch `player-avatars`, not on `main`.

## Review Focus

1. A file that is not an image, or an image that the browser cannot decode: the profile shows a short error and keeps the current avatar.
2. A photo from a phone with EXIF rotation: the avatar is upright (`createImageBitmap(file, { imageOrientation: "from-image" })`).
3. Safari cannot encode WebP from a canvas: the upload uses JPEG and is accepted.
4. Sample library or import preview (no saved player): no upload control, and no image request.
5. A picture that was replaced: all four places show the new picture immediately, without a page reload.

Tests for 1 to 3 are in Task 3 (pure helper tests and the manual browser check). Tests for 4 and 5 are in the manual browser check of Task 3.

---

### Task 1: Storage and API

**Files:**
- Create: `prisma/migrations/20260117000000_avatars/migration.sql`
- Modify: `prisma/schema.prisma` (add model after `Player`)
- Create: `src/domain/avatar.ts`
- Create: `src/server/avatars.ts`
- Create: `src/app/api/players/[uuid]/avatar/route.ts`
- Test: `tests/avatar.test.mjs` (new), `tests/import-stack.test.mjs` (extend)
- Modify: `docs/DATABASE_DESIGN.md` (one paragraph on `Avatar`)

**Interfaces:**
- Produces, in `src/domain/avatar.ts`:
  - `export const avatarTypes = ["image/webp", "image/jpeg"] as const`
  - `export type AvatarType = (typeof avatarTypes)[number]`
  - `export const avatarLimit = 262144`
  - `export function imageType(bytes: Uint8Array): AvatarType | null` — WebP: bytes 0–3 are `RIFF` and bytes 8–11 are `WEBP`. JPEG: bytes 0–2 are `FF D8 FF`. Other input: `null`.
  - `export const avatarVersion = (updatedAt: Date) => updatedAt.getTime().toString(36)`
  - `export const avatarUrl = (uuid: string, version: string) => string` — `/api/players/${uuid}/avatar?v=${version}`
- Produces, in `src/server/avatars.ts`:
  - `readAvatar(uuid: string): Promise<{ type: string; image: Uint8Array } | null>`
  - `saveAvatar(uuid: string, type: AvatarType, image: Uint8Array): Promise<string | null>` — `null` if no `Player` has this `uuid`, otherwise the new version string. Upsert.
  - `removeAvatar(uuid: string): Promise<void>` — `deleteMany`, no error if no row.
  - `avatarVersions(tx): Promise<Map<string, string>>` — player `uuid` → version, for Task 2. `tx` is a Prisma transaction client.

- [ ] **Step 1: Write the failing unit test** in `tests/avatar.test.mjs`

```js
import test from "node:test";
import assert from "node:assert/strict";
import { imageType, avatarVersion, avatarUrl } from "../src/domain/avatar.ts";

const bytes = (...v) => new Uint8Array(v);
const ascii = (s) => [...s].map((c) => c.charCodeAt(0));
test("image type from signature", () => {
  assert.equal(imageType(bytes(...ascii("RIFF"), 1, 2, 3, 4, ...ascii("WEBPVP8 "))), "image/webp");
  assert.equal(imageType(bytes(0xff, 0xd8, 0xff, 0xe0, 0, 0)), "image/jpeg");
  assert.equal(imageType(bytes(0x89, ...ascii("PNG"), 13, 10, 26, 10)), null);
  assert.equal(imageType(bytes(...ascii("RIFF"), 1, 2, 3, 4, ...ascii("WAVE"))), null);
  assert.equal(imageType(bytes()), null);
});
test("version and url", () => {
  assert.equal(avatarVersion(new Date(36)), "10");
  assert.equal(avatarUrl("abc", "10"), "/api/players/abc/avatar?v=10");
});
```

- [ ] **Step 2: Run it.** `node --test tests/avatar.test.mjs` → FAIL, module not found.

- [ ] **Step 3: Write `src/domain/avatar.ts`** with the interface above. Run the test again → PASS.

- [ ] **Step 4: Add the model and the migration.**

```prisma
// A picture for a player. The key is the uuid from the backup and there is
// no relation, so that an import does not delete the picture.
model Avatar {
  playerUuid String   @id
  type       String
  image      Bytes
  updatedAt  DateTime @default(now()) @updatedAt
}
```

```sql
-- Pictures for players. No foreign key: an import replaces all players.
CREATE TABLE "Avatar" (
    "playerUuid" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "image" BYTEA NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Avatar_pkey" PRIMARY KEY ("playerUuid")
);
```

Run `npx prisma generate` → no error.

- [ ] **Step 5: Write `src/server/avatars.ts`** with the interface above, on `database()` from `src/server/db.ts`.

- [ ] **Step 6: Write the route** `src/app/api/players/[uuid]/avatar/route.ts`. All replies but a successful `GET` are JSON through `reply` from `src/server/reply.ts`. Do the checks in this sequence:

| Method | Checks and replies |
| --- | --- |
| all | `uuid` fails `z.guid()` → 400 `{ error: "Invalid player" }`. Database error → 503 `{ error: "Avatar unavailable" }`. |
| `GET` | No row → 404. Row → 200, body is the bytes, `Content-Type` is the stored type, `Cache-Control: private, max-age=31536000, immutable`, `X-Content-Type-Options: nosniff`. |
| `PUT` | Not same origin → 403. Content type not in `avatarTypes` → 415. `content-length` header absent or more than `avatarLimit` → 413. Read `arrayBuffer()`; `byteLength` is 0 or more than `avatarLimit` → 413. `imageType(bytes)` is not equal to the content type → 422 `{ error: "Invalid image" }`. `saveAvatar` gives `null` → 404 `{ error: "Player unavailable" }`. Otherwise 200 `{ avatar: version }`. |
| `DELETE` | Not same origin → 403. Otherwise `removeAvatar`, 200 `{ avatar: null }`. |

- [ ] **Step 7: Extend `tests/import-stack.test.mjs`.** After the first confirmed import and before the second one, with `const uuid = a.players[0].uuid`, `const url = base + "/api/players/" + uuid + "/avatar"` and `const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 16, 74, 70, 73, 70])`, assert:

```js
const put = (body, headers = {}) =>
  fetch(url, { method: "PUT", body, headers: { "Content-Type": "image/jpeg", Origin: base, ...headers } });
assert.equal((await fetch(url)).status, 404);
assert.equal((await put(jpeg, { Origin: "https://outside.invalid" })).status, 403);
assert.equal((await put(jpeg, { "Content-Type": "image/png" })).status, 415);
assert.equal((await put(new Uint8Array(262145))).status, 413);
assert.equal((await put(new Uint8Array([1, 2, 3, 4]))).status, 422);
assert.equal((await fetch(url.replace(uuid, crypto.randomUUID()), { method: "PUT", body: jpeg, headers: { "Content-Type": "image/jpeg", Origin: base } })).status, 404);
assert.equal((await fetch(base + "/api/players/x/avatar")).status, 400);
const saved = await put(jpeg);
assert.equal(saved.status, 200);
const { avatar } = await saved.json();
const got = await fetch(url + "?v=" + avatar);
assert.equal(got.headers.get("content-type"), "image/jpeg");
assert.deepEqual(new Uint8Array(await got.arrayBuffer()), jpeg);
```

After the second confirmed import (the full replacement), assert that the picture stays, then delete it:

```js
assert.equal((await fetch(url)).status, 200);
assert.equal((await fetch(url, { method: "DELETE" })).status, 403); // no Origin
assert.equal((await fetch(url, { method: "DELETE", headers: { Origin: base } })).status, 200);
assert.equal((await fetch(url)).status, 404);
```

If the second import of the test does not contain `a.players[0]`, do the "stays" check on a player that is in both imports. Put the code in the `try` block so that the existing cleanup applies.

- [ ] **Step 8: Verify.** `npm run typecheck` → no errors. `npm test` → all pass (stack tests show as skipped without the `TEST_IMPORT_*` variables). If a disposable stack is available (`docker compose up` on a fresh volume, see the comment at the top of `tests/import-stack.test.mjs`), run the stack test with `TEST_IMPORT_ORIGIN` and `TEST_IMPORT_DATABASE_URL` → PASS. If no stack is available, report that the stack test did not run.

- [ ] **Step 9: Add one paragraph on `Avatar` to `docs/DATABASE_DESIGN.md`** (purpose, key, why no relation), then commit.

```bash
git add prisma src/domain/avatar.ts src/server/avatars.ts "src/app/api/players" tests docs/DATABASE_DESIGN.md
git commit -m "Store a picture for each player and supply it through the API"
```

---

### Task 2: Avatar version in the library data

**Files:**
- Modify: `src/domain/preview.ts:109-114` (`Player` type)
- Modify: `src/domain/explorer.ts` (`identity` at line 147, `Source.players` at line 123)
- Modify: `src/server/library.ts:30-70` (`savedLibrary`)
- Test: `tests/explorer.test.mjs`

**Interfaces:**
- Consumes: `avatarVersions(tx)` from Task 1.
- Produces: `Player.avatar?: string` — the version string. It is set only on players of the saved library that have a picture. `library.me` and the `players` of each play carry it too, because they come from the same `people` map.

- [ ] **Step 1: Write the failing test** in `tests/explorer.test.mjs`: call `explore` with a source in which one player has `avatar: "10"` and one has none (use the source builder that the file already uses). Assert that the first player of the result, the same player in `plays[0].players`, and `me` (when `meId` is that player) have `avatar === "10"`, and that the other player has no `avatar` key with a value.

- [ ] **Step 2: Run it.** `node --test tests/explorer.test.mjs` → FAIL on the new test.

- [ ] **Step 3: Add `avatar?: string` to `Player`** and pass it through `identity`. Locations use the same `identity` function and get `avatar: undefined`; that is correct.

- [ ] **Step 4: In `savedLibrary`,** call `avatarVersions(tx)` in the transaction and add `avatar: versions.get(p.uuid)` to each player before `explore`.

- [ ] **Step 5: Verify.** `node --test tests/explorer.test.mjs` → PASS. `npm run typecheck` → no errors. `npm test` → all pass.

- [ ] **Step 6: Commit.**

```bash
git add src/domain/preview.ts src/domain/explorer.ts src/server/library.ts tests/explorer.test.mjs
git commit -m "Give each saved player the version of its picture"
```

---

### Task 3: Avatar component, upload and remove

**Files:**
- Create: `src/app/avatar.tsx` (component, client store, browser resize)
- Modify: `src/domain/avatar.ts` (add `cropBox`)
- Modify: `src/app/explorer/profile.tsx:245`
- Modify: `src/app/explorer/index.tsx:249`
- Modify: `src/app/board/tiles.tsx:753`
- Modify: `src/app/dashboard.tsx:331`
- Modify: `src/app/globals.css` (near `.avatar`, line 217), `src/app/explorer/explorer.css` (near `.identity .avatar`, line 821)
- Test: `tests/avatar.test.mjs`
- Modify: `docs/PRODUCT_REQUIREMENTS.md` (Players row: one sentence on pictures)

**Interfaces:**
- Consumes: `Player.avatar` (Task 2), `avatarUrl`, `avatarTypes`, `avatarLimit` (Task 1), the `PUT` and `DELETE` routes (Task 1).
- Produces, in `src/domain/avatar.ts`:
  - `cropBox(width: number, height: number): { x: number; y: number; size: number }` — the largest center square, with integer `x` and `y`.
- Produces, in `src/app/avatar.tsx` (`"use client"`):
  - `<PlayerAvatar player={Player} />` — renders `<i className="avatar">`. With a version and a `uuid`: an `<img alt="" src={avatarUrl(uuid, version)} loading="lazy" />` inside. Otherwise the first letter of the name, as now.
  - `<AvatarEditor player={Player} />` — the avatar as a button that opens a hidden `<input type="file" accept="image/*">`, plus a small "Remove picture" button when a picture exists, plus one line of error text. It shows a busy state during the request.
  - A module store (`useSyncExternalStore`) that maps player `uuid` → version or `null`. An entry of the store overrides `player.avatar`. `AvatarEditor` writes the store after a successful `PUT` (`avatar` from the reply) or `DELETE` (`null`). `PlayerAvatar` reads it. This makes all places show the change without a reload.
  - `shrink(file: File): Promise<Blob>` — `createImageBitmap(file, { imageOrientation: "from-image" })`, draw `cropBox` to a 256 × 256 canvas on a white background, `toBlob("image/webp", 0.85)`; if `blob.type` is not `image/webp`, `toBlob("image/jpeg", 0.85)`. It rejects if the decode fails.

- [ ] **Step 1: Write the failing test** in `tests/avatar.test.mjs`

```js
import { cropBox } from "../src/domain/avatar.ts";
test("center square", () => {
  assert.deepEqual(cropBox(400, 300), { x: 50, y: 0, size: 300 });
  assert.deepEqual(cropBox(300, 401), { x: 0, y: 50, size: 300 });
  assert.deepEqual(cropBox(256, 256), { x: 0, y: 0, size: 256 });
});
```

- [ ] **Step 2: Run it.** `node --test tests/avatar.test.mjs` → FAIL, `cropBox` is not exported.

- [ ] **Step 3: Write `cropBox`.** Run the test → PASS.

- [ ] **Step 4: Write `src/app/avatar.tsx`** with the interface above. Rules:
  - `AvatarEditor` renders only `PlayerAvatar` (no controls) when `player.uuid` is absent, when the library is a sample, or when the library is an import preview. Give it a prop `editable: boolean` and let the caller compute it from the library (`!library.sample` and the library is the saved one; see how `src/app/dashboard.tsx:104` selects `temp ?? saved?.library ?? demo`).
  - Error texts: decode failure → "This file is not an image that the browser can read." Failed request → "The picture was not saved. Try again."
  - The button has `aria-label="Change picture of <name>"` and `title="Change picture"`.

- [ ] **Step 5: Add the styles.** `.avatar` gets `overflow: hidden`; `.avatar img` fills the circle with `object-fit: cover`. Style the editor controls in `explorer.css` with the tokens of `docs/DESIGN_SYSTEM.md`: the avatar button shows a focus ring and a hover overlay, and "Remove picture" is a quiet text button.

- [ ] **Step 6: Use the components.**
  - `src/app/explorer/profile.tsx:245`: for a player, `<AvatarEditor player={item} editable={…} />`. The location branch stays as it is.
  - `src/app/explorer/index.tsx:249`: for people, `<PlayerAvatar player={item} />`. The location branch stays.
  - `src/app/board/tiles.tsx:753`: `<PlayerAvatar player={item} />`.
  - `src/app/dashboard.tsx:331`: when `library.me` exists, show its picture in the `<i>` if there is one; keep the `"?"` for a guest. The `.profile i` style must clip the image in the same way as `.avatar`.

- [ ] **Step 7: Verify with tools.** `npm run typecheck` → no errors. `npm test` → all pass. `npm run build` → success.

- [ ] **Step 8: Verify in the browser** (`npm run dev` against a database with an imported library). Check each line and report the result of each:
  1. Player profile: click the avatar, select a landscape photo → the square picture shows on the profile, in the player list, in the "frequent players" tile and (for "me") in the sidebar, without a reload.
  2. Reload the page → the picture stays.
  3. Select a second photo → the new picture replaces the first one in all places.
  4. Select a text file renamed to `.jpg` → the error text shows and the picture does not change.
  5. "Remove picture" → the letter comes back in all places.
  6. A phone photo with rotation → upright.
  7. Sample library (no import) and import preview → no upload control, and the network panel shows no request to `/api/players/`.
  8. Location profile → no change.
  9. Light theme and one dark theme → the controls are readable.

- [ ] **Step 9: Add one sentence to the Players row of `docs/PRODUCT_REQUIREMENTS.md`,** then commit.

```bash
git add src/app src/domain/avatar.ts tests/avatar.test.mjs docs/PRODUCT_REQUIREMENTS.md
git commit -m "Upload, show and remove a picture for each player"
```
