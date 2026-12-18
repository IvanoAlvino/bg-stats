# PostgreSQL data model

[Architecture](ARCHITECTURE.md) · [Import mapping](IMPORT_FORMAT.md) · [Metric definitions](ANALYTICS.md)

This is a proposed logical design for Prisma migrations. Table names describe responsibility. A revision identifies the active import and guards against stale jobs. It does not imply a browsable archive.

## Identity and ownership

Use independent internal primary keys. Within each source entity type, enforce unique source UUIDs and unique local IDs when present. Source integer IDs resolve references **within one file**. Match web preferences across imports by entity type and source UUID. Keep unmatched preferences inactive and visible for repair. Never guess a player from a name, seat, BGG username or reused integer.

A BGG game ID links catalog information. Multiple local records may share that ID. A copy, version, play and catalog game have different identities. Store their external identifiers separately. Store each game’s base and expansion flags independently.

| Lifetime | Contents | On confirmed import |
| --- | --- | --- |
| Source snapshot | Imported entities and approved metadata | Replace in a transaction |
| Derived | Sessions, ratings, unlocks, aggregates | Invalidate and rebuild |
| Web-owned | Layouts, favorites, goals, report templates, saved views, overrides, settings | Retain and reconcile stable references |
| External cache | BGG facts, licensed artwork entries and rank observations | Retain subject to policy and expiry |
| Operational | Active revision, preview metadata, jobs, last import summary | Advance revision, expire tokens and supersede old work |

### Report templates

`ReportState` holds one independently revisioned list of up to 30 named, versioned templates. A same-origin write locks the active library revision and checks the template revision before replacement. Stale writes return HTTP 409. Filter references use source UUIDs and remain unchanged when an import removes records. Local preview identities and privacy switches are excluded from persistent configuration. The browser builds downloads from the current library. Report files are never stored in PostgreSQL.

## Imported entities

| Entity | Keys, relationships and meaningful fields |
| --- | --- |
| Library | Singleton, revision, source version, export time, import time, nullable personal player identity, compatibility status |
| Game | Source UUID and ID, optional BGG ID, name, original title, year, designer text, player and duration ranges, age, scoring flags, raw rating and image references |
| GameCopy | Source UUID, game FK, edition and collection IDs, version label, independent ownership and wishlist flags, acquisition date, decimal price, currency and copy rating |
| Player | Source UUID and ID, display name, anonymous and NPC flags. Keep optional external names private. |
| Location | Source UUID and ID, display name and authorized metadata |
| Play | Source UUID, game FK, optional location and copy FKs, source date/time, precision, duration, board, comments, rounds, source mode, team, ignored and manual-winner flags |
| PlayExpansion | Play FK, expansion game FK, source ordinal. Retain the original association even for dual-purpose titles. |
| PlayResult | Play FK and participant ordinal, player FK, optional score UUID, raw and decimal score, rank, winner, team, team role, role, seat, start flag, new-player flag and NPC override |
| ScoreSheet | Unique play FK, version, variant, language, scoring mode and template metadata |
| SheetSection / SheetRow | Ordered group or round, ordered row, template ID, label, repetition, subtotal and sign flags |
| SheetValue | Row FK, source key, optional result FK, raw value and parsed numeric value. Preserve ambiguous values separately from attributed values. |
| SourceTag / SourceGroup | Independent source entities with type, ID and UUID. Preserve group tokens until their semantics are known. |
| PlayerTag / PlayTag | Entity FK and tag FK with optional link metadata |
| SourceChallenge | Opaque source payload pending a verified nonempty format. Keep separate from web goals. |

```text
Game 1 ── * GameCopy
Game 1 ── * Play * ── 0..1 Location
Play 1 ── * PlayResult * ── 1 Player
Play 1 ── * PlayExpansion * ── 1 Game
Play 1 ── 0..1 ScoreSheet 1 ── * SheetSection
SheetSection 1 ── * SheetRow 1 ── * SheetValue
SheetValue * ── 0..1 PlayResult
```

An explicit copy association must belong to the played game. A sheet result must belong to the same play. Validate these during import and use compound constraints where feasible. Participant ordinal accommodates repeated anonymous placeholders. Never force one result per player per play.

## Persistent tables and derived outputs

| Group | Proposed tables and constraints |
| --- | --- |
| Preferences | Singleton Settings, named DashboardLayout with version and breakpoint positions, SavedFilter, Favorite, ReportState. Validate versioned JSON configuration with Zod. |
| Personal corrections | SessionOverride with split, join or exclusion by play UUID and a previous play UUID for joins. BggMatch by game UUID. Keep unresolved links visible. |
| Challenges | GoalState stores up to 60 versioned web definitions and a revision for optimistic concurrency. Each server save checks the library revision under lock. Progress, history and achievement evidence are computed on demand. |
| Catalog | BggGame, contributor and taxonomy link tables, related games, images and refresh state. RankObservation unique by catalog ID, ranking category and observation time. |
| Computations | Session, SessionPlay, RatingHistory, RatingSummary, AchievementProgress and metric aggregates. Include revision, applicable rules version and subject. One inferred session per play per rules run. |
| Operations | PreviewToken with expiry, digest and expected revision. Job with state, lease, retry count and error code. LastImportSummary with aggregate counts and timestamps only. |

Use foreign keys with controlled cascades within each replaceable hierarchy. Never cascade from imported tables into web settings or external history. Store persistent selectors as typed UUID references without destructive FKs. Keep user-defined data when an imported target disappears and reactivate it only on a valid match.

## Types, queries and migrations

- Use fixed-point numeric columns for money and scores. Preserve raw score strings and unknown units. Enforce nonnegative known durations and positive normalized ranks. Preserve missing booleans where absence changes meaning.
- Keep source calendar dates and local time separately from interpreted instants. Use timezone-aware timestamps for operational events. Keep unknown precision distinct from exact midnight.
- Use bounded JSONB for source-specific extensions and structured configuration. Promote fields needed for joins and filters to typed columns. Exclude credentials and unnecessary device metadata. Restrict private notes to intentional views.
- Index plays by date and UUID, game/date, location/date, participants by player/play, expansions by game/play, copies by game and ownership, ratings by game/player/revision/order, and jobs by state/next attempt. Validate plans before adding more indexes.
- Aggregate at the requested grain. Joining three participants and two expansions creates six rows for one play. Filter via existence checks or preaggregate before summing durations.
- Apply reviewed Prisma migrations before readiness. Test from an empty database and a previous release with synthetic preferences. A migration failure must preserve volumes and block new writes until repaired. Follow [restore procedures](DEPLOYMENT.md).
