# BG Stats JSON import contract

[Data model](DATABASE_DESIGN.md) · [Analytics](ANALYTICS.md) · [Architecture](ARCHITECTURE.md)

**Confirmed workflow** — manual upload of a full Android backup, preview, explicit confirmation and atomic replacement. There is no incremental synchronization, archive of uploads or automatic write-back.

## Milestone 2 implementation

The server accepts a raw UTF-8 JSON request body up to 32 MiB. Requests must come from the same origin. The application stores no uploaded file and sends no backup values to BGG. The server can read both the preview and confirmation bodies. The separate browser-only option sends neither.

| Route | Request and result |
| --- | --- |
| `POST /api/import/preview` | Validate the file and return a single-use token, previous and incoming counts, removals by UUID, older-export warning and coverage. |
| `POST /api/import/confirm` | Send identical bytes, `X-Import-Token` and `X-Confirm-Import: replace`. Revalidate and lock the library state row before consuming the token. Return the committed revision and summary. |
| `GET /api/status` | Return the current revision, import time and summary, or a null current import on a new stack. |

Preview records contain a token hash, file digest, revision and expiry. Tokens expire after 15 minutes. Expired metadata is removed on a subsequent preview. The application retains the latest library summary only. Unknown optional fields outside supported metadata may be omitted. This is an analytics import, not a backup archive.

The importer requires source UUIDs and the core arrays below. It preserves tags, groups and custom challenge payloads in JSON, and links recognized participant and play tags by source ID. It represents score sections by type and index on ordered rows, with per-cell values and participant positions. Imported local dates are preserved. Dashboard metrics currently read the committed data on demand. Ratings replay on demand in the browser. Goals and achievements recalculate from active plays. Live BGG enrichment is off unless the server has a BGG token.

## Evidence and limits

The observed Android export reports BG Stats v6.15.1. Field names below come from that structure. Presence in one export does not guarantee that another version includes a field or uses the same codes. No personal values or real backup fragments are required for tests.

| Source path | Interpretation |
| --- | --- |
| `userInfo` | Read `appVersion`, `exportDate` and `meRefId`. Resolve the personal player through `players[].id`. Do not retain device details or assume the first player is the owner. |
| `games[]` | Index `id` and `uuid`. Preserve `name`, `bggId`, `bggName`, `bggYear`, `designers`, `urlImage`, `urlThumb`, `minAge`, player/time ranges, `rating` and scoring flags. The browser loads `urlThumb` and `urlImage` as covers only when they are HTTPS links to `cf.geekdo-images.com`. The server never fetches them. |
| `games[].copies[]` | Link to parent. Preserve `uuid`, `bggCollId`, `bggVersionId`, `versionName`, `year`, status flags and `wishlistStatus` independently. |
| `players[]` | Index `id` and `uuid`. Import `name`, `isAnonymous`, optional tags and metadata including `isNpc`. |
| `locations[]` | Index `id` and `uuid`. Retain display name. |
| `plays[]` | Key by `uuid`. Resolve `gameRefId` and `locationRefId`. Use `playDate` for activity. Keep `entryDate` and `modificationDate` separate. The play’s `bggId` is not the game's catalog key. |
| `plays[].playerScores[]` | Resolve `playerRefId`. Parse `score`, `rank`, `winner`, `team`, `teamRole`, `role`, `seatOrder`, `startPlayer`, `newPlayer` and result metadata. |
| `plays[].expansionPlays[]` | Resolve `gameRefId` through the same game index. These are associations, never extra plays. |
| `tags[]` and `groups[]` | Resolve player and play `tagRefId` to tag ID. Do not assume `tag.group` is a group ID or that groups represent game nights. |
| `challenges[]` | Empty in the observed format sample. Validate the container, preserve bounded opaque entries and warn on unsupported content. Never invent completion rules. |
| `deletedObjects[]` | Tombstones. Exclude from active rows and counts. They cannot delete web settings, cache entries or preferences. |

## Second decoding pass

Several fields are strings containing JSON. Decode only recognized paths with bounded size, nesting and array lengths. Distinguish an absent field, empty string, invalid JSON and a valid empty collection. Do not recursively decode arbitrary text.

| Encoded field | Data to extract or preserve |
| --- | --- |
| Game `metaData` | `CollectionHistory`, added boards, roles and expansions. History keys and values need verification before deriving historical ownership. |
| Copy `metaData` | `AcquisitionDate`, `PricePaid`, `PricePaidCurrency`, `AcquiredFrom`, `Rating`, language, publisher and private comments. Missing prices remain unknown. |
| Play `metaData` | `playUsedGameCopy`, `playGameCopyUuid`, optional owner and version hints. Resolve UUID only after copies are indexed. |
| Result `metaData` | `scoreUuid` and optional `isNpc`. Retain player-level NPC status when no explicit override exists. |
| `scoresheet` | Version, `scoreType`, language, variant and ordered `groups` or `rounds`. Each contains `rows` with labels, template IDs, flags and a `scores` map. |
| `playImages` | Array of references. Retain the count only. Device paths do not include media. Do not open local paths or automatically fetch imported URLs. |

For a sheet cell, match its key against result score UUIDs and player UUIDs within that play. Accept a unique result only. Overlapping identifiers in the sample do not establish which namespace is canonical. Preserve unresolved cells with warnings. Keep templates without populated cells. Do not double-count subtotals or apply a negative sign twice. Recorded final scores remain authoritative.

## Normalization and compatibility

- Expect UTF-8 JSON with an object root. Require core arrays for games, players, locations and plays. Warn for missing recognized optional sections. A truncated file or an unexpected root must never clear the library.
- Require unambiguous keys and valid core relationships. Reject duplicate primary identities, missing played games, broken participant references or invalid dates. Support explicitly missing optional locations. Flag an unknown supplied location or copy instead of fabricating one.
- Preserve `board`, `comments`, `rounds`, `usesTeams`, `manualWinner`, `ignored` and `scoringSetting`. Interpret modes through tested rules. Unknown mode codes need diagnostics. An ignored play is not automatically an incomplete one.
- Parse numeric score strings strictly. Blank, null or unparseable scores yield missing numeric values. Preserve a genuine zero score. Treat nonpositive ranks and seats as unknown. Zero `durationMin` means unrecorded under the proposed rules.
- Read `isBaseGame` and `isExpansion` independently, including integer flags. Treat `cooperative`, `highestWins`, `noPoints` and `usesTeams` as game defaults. Per-play evidence can change classification.
- Keep original local dates. Apply the configured IANA timezone when an offset is absent. Flag ambiguous times for ordering. Never substitute entry time for an unknown session start.
- Do not infer the meaning or scale of rating fields, collection history codes, wishlist levels or scoring enums from magnitude alone. Keep source values until verified.
- A compatible new version may preview with warnings after structural checks. Unknown required shapes or ambiguous identities block confirmation. Report diagnostics by field path, severity and reason without raw values.

## Safe replacement

1. Validate file and nested limits before creating persistent source rows. Use a digest and expiring token bound to the current revision. Never trust a browser-supplied summary.
2. Preview record counts, date range, coverage, unresolved optional references, current versus incoming size and possible removals. Clearly flag an older export or empty library and require explicit acknowledgement for destructive replacement.
3. On confirmation, verify the same bytes and token, revalidate and acquire the import lock. Reject stale or replayed confirmations. Cancellation and expiry leave the library intact.
4. In one transaction invalidate dependent outputs, clear imported children before parents, insert normalized parents before children, resolve links and verify counts. Advance the revision. Queue rebuilds when background calculations are implemented. Preserve persistent tables described in the [data model](DATABASE_DESIGN.md).
5. Roll back on any database error. After commit expose basic views, recalculate derived data and request permitted enrichment independently. An unavailable integration cannot undo a successful replacement.
6. Discard temporary file contents on completion or cancellation. Keep only the current summary and operational diagnostics. Recovery after a successful replacement requires another backup or database restore.

## Synthetic acceptance cases

| Input or event | Expected outcome |
| --- | --- |
| Two copies, one title, two expansions on one play | Two distinct copies, one played title, one play and two expansion links |
| Numeric zero, blank and null scores | One valid zero and two missing values |
| Empty sheet, populated round sheet and unmatched cell | Template retained, valid cells linked, unmatched cell warned |
| Duplicate UUID, dangling mandatory reference or malformed root | No confirmation, diagnostic identifies the path |
| Missing optional metadata or invalid optional sheet string | Valid core rows survive with a warning and partial coverage |
| Reused local IDs with different UUIDs | No reassignment of favorites or session overrides |
| Two previews, one commit | Second stale preview rejected |
| Same valid file confirmed twice via fresh previews | Equivalent imported totals with no duplicate rows |
| Injected error after clearing old records | Previous library and preferences remain intact |
| File containing markup, formulas or device URLs | Data stays inert in previews, displays and exports |
