# BoardGameGeek enrichment and discovery

[Product requirements](PRODUCT_REQUIREMENTS.md) · [Data model](DATABASE_DESIGN.md) · [Deployment](DEPLOYMENT.md)

**Decision** — enrich the local catalog with BoardGameGeek (BGG) information. BG Stats remains the authority for plays, personal ratings, ownership, editions and private notes. Core import, analysis and reporting must work without BGG.

## Live access with an API key

Since 2025-07-02 the BGG XML API requires an approved application and a bearer token. Live access is on when the server has `BGG_ENABLED=true` and `BGG_API_TOKEN`. Without them the app uses only the sources of the next section, and refresh requests return HTTP 503.

| Rule | Value in this build |
| --- | --- |
| Operations | `GET https://boardgamegeek.com/xmlapi2/thing?id=<ids>&stats=1` and `GET https://boardgamegeek.com/xmlapi2/hot?type=boardgame` only. No `www.` host name. |
| Credential | `Authorization: Bearer <token>`. The token stays on the server. No API route returns it. |
| Batch | At most 20 IDs for each request (`batchSize` in `src/server/bgg/provider.ts`). |
| Pacing | One request for each 5 seconds, one worker (`spacingMs` in `src/server/bgg/service.ts`). The worker obeys `Retry-After`. |
| Retention | Facts expire after 30 days (`ttlMs`). Expired facts do not show until a refresh. |
| Sent data | Public BGG game IDs only. No plays, players, notes, purchases or search text. |
| Credit | "Data from BoardGameGeek" with a link, in the BoardGameGeek dialog, in Discover and in Settings. |

**Not verified against the BGG pages.** BGG refuses automated reads of its API guide and terms (HTTP 403 on 2026-12-20), and no live request was made during development. The batch limit, the bare host name, non-commercial use and the credit requirement come from secondary sources. The pacing value is a conservative default. Before you set the token on a server, read <https://boardgamegeek.com/using_the_xml_api> and the approval message, compare them with this table and change the constants if they differ. Make one manual request to confirm the token.

What the lookup stores (`factsSchema` in `src/domain/catalog.ts`): name, designers, mechanics, categories, families, year, age, player and time ranges, weight, average rating, category ranks, description as plain text (4,000 characters maximum), the best and the recommended player counts from the `suggested_numplayers` poll, and the expansions that BGG lists. Artwork URLs are ignored.

Queue behaviour (`CatalogQueue` in `src/server/bgg/cache.ts`):

- An import and the Refresh controls queue the resolved IDs of the library. A manual match wins over the imported ID.
- **Buy ideas.** The top 300 ranked base games of the uploaded rank file that are not in the library are queued after the library. A refresh gets them again only after they expire. `GET /api/bgg` returns them as `candidates`, and Discover › Buy › "BGG top ranked" scores them. Without a rank file there are no candidates.
- **Hot list.** A refresh also gets the BGG hot list, at most one time in 12 hours, and stores ID, position, name and year in `BggHot`. Its games that are not in the library are queued last. Discover › Buy › "BGG hot games" scores them. This source needs no rank file. The user confirmed on 2026-12-20 that the endpoint works with the token; the parser was written from the documented format, not from a saved reply.
- An ID that BGG leaves out of a good reply becomes `unavailable`. One bad entry does not reject the other entries of the batch.
- The worker checks the library revision and the eligible IDs before each publication. Failed refreshes preserve unexpired facts. An authorization failure pauses the worker until the server restarts.
- Queued work survives a restart in `BggCache`. A catalog read continues it, and queues missing and expired entries, at most one time in 10 minutes.
- `BggMatch` stores corrections by source game UUID. A null ID explicitly unlinks a game. Removing the correction restores the imported ID.

## Sources without an API key

1. **Covers from the backup.** The BG Stats export stores `urlThumb` and `urlImage` for each game. `coverUrl()` in `src/domain/catalog.ts` accepts only HTTPS links to `cf.geekdo-images.com` without credentials or port. The browser loads them with `referrerPolicy="no-referrer"`. The Content-Security-Policy allows only that image host. The server does not fetch, cache or export the images. The **Show BGG cover images** setting turns them off.
2. **Rank data dump.** BGG publishes a daily CSV of ranks and ratings for all games at `boardgamegeek.com/data_dumps/bg_ranks` (sign-in required). The BGG wiki says that this file falls under the XML API terms. The user downloads it and uploads it in Settings. `src/domain/rankings.ts` parses it by column name. `POST /api/bgg/ranks` (`src/server/bgg/ranks.ts`) saves it in one transaction:
   - `BggRanking` — current row for every game in the file. Replaced on each upload.
   - `BggRankFile` — date, row count and file name of the current data. An older file is refused with HTTP 409.
   - `BggRankHistory` — one row for each upload and each BGG ID in the library.
   - `catalogRecords()` adds this data as `community` to each record, using the resolved ID (manual match first). It works while live access is disabled.

The current BGG rank file has about 170,000 rows (12 MB as CSV). A test upload of that size takes about 10 seconds.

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

**What should I buy?** Use the unowned titles of the library, or the top ranked games of the rank file, and locally computed interests. Exclude owned titles by default. Show designer or mechanic matches, missing collection niches, typical group fit and similarity to enjoyed games. Distinguish an unavailable candidate list from zero matches. Only label a Top 100 comparison when a verified complete ranking is available.

## Acceptance checks

Use synthetic adapter responses for disabled access, absent credentials, unknown IDs, throttling, queued results, invalid XML, redirects, expired images, partial results and offline operation. Confirm that duplicate IDs share a refresh, a private address receives no request, personal fields never appear in request payloads and a successful import remains usable during failures. Verify a permitted live lookup separately before declaring integration ready.
