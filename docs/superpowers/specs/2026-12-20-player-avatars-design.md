# Player avatar pictures: design

Date: 2026-12-20. Status: approved by the owner.

## Intent

The owner can upload a picture for each player. The app shows that picture as
the avatar of the player instead of the initial letter.

## Goals

- Upload, replace and remove a picture for a player.
- Show the picture in all places that show a player avatar: the player list,
  the player profile and the "frequent players" tile on the board.
- A picture stays after a new import of the BG Stats backup.

## Non-goals

- Pictures for locations.
- Pictures in PDF reports and other exports.
- Image processing on the server.

## Anti-goals

- A second persistent volume in the Portainer stack.
- A picture that is lost when the library is imported again.

## Constraints

- Each import deletes all `Player` rows and creates them again
  (`src/server/library.ts`). Thus the picture cannot be a column of `Player`
  and cannot have a foreign key to `Player`.
- The only persistent storage is the PostgreSQL volume.
- The content security policy permits `img-src 'self' data: blob:`. Pictures
  that the app supplies from its own origin are permitted.
- Routes that write must do the same origin, content type and size checks as
  `src/app/api/settings/route.ts`.

## Approaches

1. **Bytes in PostgreSQL, key is the player `uuid` (selected).** One new
   table. No new volume. The database backup includes the pictures. Rows are
   small because the browser decreases the image size before the upload.
2. **Files on a new volume.** Rejected: it adds a second volume to the stack
   and a second item to back up, and the deployment document tells us to keep
   the stack simple.
3. **Data URL in the `Player.data` JSON or in `Settings`.** Rejected: the
   import deletes `Player` rows, and a data URL in `Settings` makes each
   settings reply large.

## Design

### Storage

New Prisma model and migration:

```prisma
model Avatar {
  playerUuid String   @id
  type       String
  image      Bytes
  updatedAt  DateTime @default(now()) @updatedAt
}
```

No relation to `Player`. A row for a player that is not in the library does
no harm and is not shown.

### Upload in the browser

- On the player profile, a click on the avatar opens a file selector
  (`accept="image/*"`).
- The browser crops the image to a center square, changes its size to
  256 × 256 px on a canvas and encodes it as WebP (quality approximately 0.85).
  Some browsers (Safari) cannot encode WebP from a canvas. In that case the
  browser encodes JPEG. The `type` column keeps the content type.
- The browser sends the bytes with `PUT`. The result is approximately 20 kB.
- A "Remove" action is available when a picture exists.

### API

`/api/players/[uuid]/avatar`:

| Method | Behavior |
| --- | --- |
| `GET` | Reply with the bytes, the stored content type, and a cache header. 404 if there is no picture. |
| `PUT` | Same origin check. Content type must be `image/webp` or `image/jpeg` (415 if not). Maximum 256 kB (413 if larger). The bytes must have the signature of that type (422 if not). The player `uuid` must exist (404 if not). Upsert the row. |
| `DELETE` | Same origin check. Delete the row. |

Errors use the same codes as the other routes: 403, 413, 415, 422, 503.

### Display

- The library data that the client receives includes, for each player, the
  update time of the avatar (or nothing). The image URL is
  `/api/players/<uuid>/avatar?v=<update time>`, so that a new picture replaces
  the cached one.
- One shared avatar component shows the picture if one exists. If not, it
  shows the letter on the colored circle, as now.
- The component is used in `src/app/explorer/index.tsx`,
  `src/app/explorer/profile.tsx`, `src/app/board/tiles.tsx` and the "My
  profile" button of the sidebar in `src/app/dashboard.tsx`.

### Tests

- Route tests: upload, replace, get, delete, bad origin, bad type, too large,
  unknown player.
- A test that an avatar stays after a second import.

## Left to the builder

- The exact look of the upload and remove controls on the profile, in line
  with `docs/DESIGN_SYSTEM.md`.
- How the avatar update time gets into the client data (in the library query
  or in a small separate request).
- The cache header values.
