# BoardGameGeek enrichment and discovery

[Product requirements](PRODUCT_REQUIREMENTS.md) · [Data model](DATABASE_DESIGN.md) · [Deployment](DEPLOYMENT.md)

**Decision** — enrich the local catalog with BoardGameGeek (BGG) information. BG Stats remains the authority for plays, personal ratings, ownership, editions and private notes. Core import, analysis and reporting must work without BGG.

## Sources without an API key

Since 2025-07-02 the BGG XML API requires an approved application and a bearer token. Until BGG approves the application, two sources need no key:

1. **Covers from the backup.** The BG Stats export stores `urlThumb` and `urlImage` for each game. `coverUrl()` in `src/domain/catalog.ts` accepts only HTTPS links to `cf.geekdo-images.com` without credentials or port. The browser loads them with `referrerPolicy="no-referrer"`. The Content-Security-Policy allows only that image host. The server does not fetch, cache or export the images. The **Show BGG cover images** setting turns them off.
2. **Rank data dump.** BGG publishes a daily CSV of ranks and ratings for all games at `boardgamegeek.com/data_dumps/bg_ranks` (sign-in required). The BGG wiki says that this file falls under the XML API terms. The user downloads it and uploads it in Settings. `src/domain/rankings.ts` parses it by column name. `POST /api/bgg/ranks` (`src/server/bgg/ranks.ts`) saves it in one transaction:
   - `BggRanking` — current row for every game in the file. Replaced on each upload.
   - `BggRankFile` — date, row count and file name of the current data. An older file is refused with HTTP 409.
   - `BggRankHistory` — one row for each upload and each BGG ID in the library.
   - `catalogRecords()` adds this data as `community` to each record, using the resolved ID (manual match first). It works while live access is disabled.

The current BGG rank file has about 170,000 rows (12 MB as CSV). A test upload of that size takes about 10 seconds.

## Current release

**Local discovery is available.** [Discover](../README.md#discover) uses imported metadata and recorded plays. The Buy pool is limited to the local library. Play suggestions give unfinished games in active challenge grids a bonus, subject to the picker’s filters. Community data, external candidate lists, title search against BGG, artwork and Top 100 comparisons remain unavailable.

**Live access is disabled.** On 2026-12-18 this build environment returned HTTP 403 while connecting to the documentation and terms. No application credential was available and no authenticated lookup was attempted. Setting environment variables cannot enable this build. The provider and queue have been exercised with synthetic responses only.

- The server stores corrections in `BggMatch` by source game UUID. A null ID explicitly unlinks a game. Removing the correction restores the imported ID. Missing games keep their correction until the UUID returns. Library reads and edits check the active revision.
- `BggCache` stores one entry per public game ID. `BggRank` stores category observations with timestamps. The disabled deployment never queues lookups or returns cached facts. Refresh requests return HTTP 503. Local corrections remain available.
- The adapter accepts only a positive integer ID. It requests one item at a time, rejects redirects and document type declarations, limits XML to 1 MiB and ignores artwork URLs. The queue checks the active revision and current matches before publishing. Failed refreshes preserve unexpired facts. Authorization failures pause the worker. Requests with long retry delays require a subsequent drain.
- Before enabling a live transport, verify the contract below and implement the approved pacing, retention and deletion rules, restart recovery, and any required attribution. Suppressing expired data in responses alone does not establish compliance.

## Verification before live access

API availability, authentication, rate limits, permitted storage and reuse rights have not been verified. This is a proposed integration contract. Begin with the [BGG XML API2 documentation](https://boardgamegeek.com/wiki/page/BGG_XML_API2) and the site's current terms.

1. Record the review date, applicable usage terms, application registration, credential requirements, required attribution and permitted deployment scope.
2. Verify supported operations and fields with a minimal read-only request using a public game identifier. Check batch limits, request pacing, queued responses, retry instructions and error shapes.
3. Check text, artwork, caching, retention, derivative reports and redistribution separately. Ability to retrieve an image does not establish permission to store or redistribute it.
4. Enable only verified capabilities. Keep access disabled when permission, credentials or connectivity are missing. Provide manual matching and local placeholders. Do not scrape unavailable data.

## Source precedence

| Data | Rule |
| --- | --- |
| Played titles, participants, copies, scores and notes | Imported data always wins. No BGG play or collection writes. |
| Display name | Imported title by default. Allow explicit preference for a verified alternate title. |
| Basic metadata | Use source year, designers, age, durations and player ranges immediately. Store remote values separately with provenance. |
| Description, contributors, mechanics, categories, families, weight and player recommendations | Supplement where the verified interface provides them. Keep missing attributes unknown. |
| Community rating and rank | Label as community data with observation date. Keep personal ratings separate. |
| Expansions and editions | Distinguish a catalog relationship from an expansion actually used in a play. |
| Images | Use approved remote sources and permitted cache only. Provide a local title fallback. Omit restricted artwork from exports. |

## Target refresh lifecycle

1. After commit, deduplicate valid BGG game IDs. Queue missing or expired records. Imported game IDs and play IDs are different namespaces. A manual mapping by source UUID can correct a mismatch. Require review of ambiguous title/year matches.
2. Use server-side requests to a fixed allowlist of verified HTTPS destinations. Send only required public identifiers and approved search terms. Never upload the JSON, play history, notes, locations, purchase details, player identities or personal recommendation profile.
3. Batch and pace requests according to verified limits. Honor retry guidance and back off with jitter on transient failures. Treat queued responses as pending. Pause on authorization failures. Cap retries and provide manual refresh.
4. Validate response status, size, content type and schema. Disable external entity resolution in XML. Reject untrusted redirects, embedded credentials and private or local network targets. Do not pass arbitrary backup URLs to the server's fetch or image optimization layer.
5. Update verified fields and source timestamps transactionally per item. Preserve a permitted last good result on partial failure. Record status, expiry, failure class and next attempt. Expire restricted content even when offline.
6. Display progress by queued, successful, stale, unavailable and failed counts. Provide refresh per game and for eligible records. Store historical rank only from actual observations, with category and timestamp. Never backfill unobserved dates with today's ranking.

## Discovery goals

**What should we play?** Start with owned games. Filter on selected participants, supported player counts, available time, complexity, cooperation and expansion prerequisites. Allow explicit inclusion of unknown ranges. Rank by underplay, group history, challenge progress and preferences. Explain contributing factors and show when actual duration differs from catalog estimates. Offer uniform or weighted random selection.

**What should I buy?** Use permitted candidate lists and locally computed interests. Exclude owned titles by default. Show designer or mechanic matches, missing collection niches, typical group fit and similarity to enjoyed games. Distinguish an unavailable candidate list from zero matches. Only label a Top 100 comparison when a verified complete ranking is available.

## Acceptance checks

Use synthetic adapter responses for disabled access, absent credentials, unknown IDs, throttling, queued results, invalid XML, redirects, expired images, partial results and offline operation. Confirm that duplicate IDs share a refresh, a private address receives no request, personal fields never appear in request payloads and a successful import remains usable during failures. Verify a permitted live lookup separately before declaring integration ready.
