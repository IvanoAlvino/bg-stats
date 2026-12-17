# BoardGameGeek enrichment and discovery

[Product requirements](PRODUCT_REQUIREMENTS.md) · [Data model](DATABASE_DESIGN.md) · [Deployment](DEPLOYMENT.md)

**Decision** — enrich the local catalog with BoardGameGeek (BGG) information. BG Stats remains the authority for plays, personal ratings, ownership, editions and private notes. Core import, analysis and reporting must work without BGG.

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

## Refresh lifecycle

1. After commit, deduplicate valid BGG game IDs. Queue missing or expired records. Imported game IDs and play IDs are different namespaces. A manual mapping by source UUID can correct a mismatch. Require review of ambiguous title/year matches.
2. Use server-side requests to a fixed allowlist of verified HTTPS destinations. Send only required public identifiers and approved search terms. Never upload the JSON, play history, notes, locations, purchase details, player identities or personal recommendation profile.
3. Batch and pace requests according to verified limits. Honor retry guidance and back off with jitter on transient failures. Treat queued responses as pending. Pause on authorization failures. Cap retries and provide manual refresh.
4. Validate response status, size, content type and schema. Disable external entity resolution in XML. Reject untrusted redirects, embedded credentials and private or local network targets. Do not pass arbitrary backup URLs to the server's fetch or image optimization layer.
5. Update verified fields and source timestamps transactionally per item. Preserve a permitted last good result on partial failure. Record status, expiry, failure class and next attempt. Expire restricted content even when offline.
6. Display progress by queued, successful, stale, unavailable and failed counts. Provide refresh per game and for eligible records. Store historical rank only from actual observations, with category and timestamp. Never backfill unobserved dates with today's ranking.

## Discovery

**What should we play?** Start with owned games. Filter on selected participants, supported player counts, available time, complexity, cooperation and expansion prerequisites. Allow explicit inclusion of unknown ranges. Rank by underplay, group history, challenge progress and preferences. Explain contributing factors and show when actual duration differs from catalog estimates. Offer uniform or weighted random selection.

**What should I buy?** Use permitted candidate lists and locally computed interests. Exclude owned titles by default. Show designer or mechanic matches, missing collection niches, typical group fit and similarity to enjoyed games. Distinguish an unavailable candidate list from zero matches. Only label a Top 100 comparison when a verified complete ranking is available.

## Acceptance checks

Use synthetic adapter responses for disabled access, absent credentials, unknown IDs, throttling, queued results, invalid XML, redirects, expired images, partial results and offline operation. Confirm that duplicate IDs share a refresh, a private address receives no request, personal fields never appear in request payloads and a successful import remains usable during failures. Verify a permitted live lookup separately before declaring integration ready.
