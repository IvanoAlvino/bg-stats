# Implementation roadmap

[Product requirements and document index](PRODUCT_REQUIREMENTS.md) · [Architecture](ARCHITECTURE.md) · [Deployment](DEPLOYMENT.md)

**Status** — milestones 1 through 7 and the local portion of milestone 8 are implemented. The [current release](../README.md#discover) adds play and purchase suggestions, random selection, a designer browser and manual BGG matching. Remote enrichment awaits [verification](BGG_INTEGRATION.md). Milestone 9, Activity, is next. The default layout shows frequent locations alongside personal highlights until challenge progress is available in milestone 10.

## Delivery sequence

| Milestone | Scope | Exit check |
| --- | --- | --- |
| 1 · Foundation | Next.js, TypeScript, PostgreSQL, Prisma, theme tokens, Dockerfile, Compose and health endpoints | Clean locked build, empty migration, healthy local stack, persistent preferences after restart. Verify Portainer Git build and rebuild separately on the target. |
| 2 · Import engine | [Format adapter](IMPORT_FORMAT.md), preview, validation, transactional replacement, source profile and quality diagnostics | Synthetic full backup imports twice without duplicates. Stale previews and injected failures preserve the previous library. Web preferences survive. |
| 3 · Shell | [Navigation and themes](DESIGN_SYSTEM.md), English regional preferences, global filters, search and loading states | Keyboard navigation works in both themes. Filter state survives a detail round trip. Empty library directs to import. |
| 4 · Core explorer | Library tabs and display modes, game and edition details, plays, score sheets, players and locations | Open a game, inspect a play, follow a participant and return. Distinguish copies, expansions, unknown scores and unavailable photos. |
| 5 · Dashboard | Core metrics, default layout, widget library, saved layouts, comparisons and drill-down | Save and reload a custom layout. Reconcile every displayed count with source rows. Validate responsive keyboard editing. |
| 6 · Advanced analytics | [Metric rules](ANALYTICS.md), scoring breakdowns, cooperative outcomes, per-game ratings, team play, comparisons and records | Deterministic replay on draws, teams, NPCs and conflicting ranks. Verify exclusions, uncertainty and comparison denominators. |
| 7 · Collection | Purchase analytics, ownership coverage, acquisitions, utilization and inactive titles | Verify multiple copies, missing prices, mixed currencies, incomplete history and expansion-only use. |
| 8 · Enrichment and discovery | [BGG adapter](BGG_INTEGRATION.md), local caching, refresh controls, rank observations, recommendations and random selection | Pass fake-provider tests with partial and unavailable data. Verify current terms, access and a live permitted lookup before enabling remote features. |
| 9 · Activity | Calendar, heatmaps, session suggestions and corrections, gaming groups, streaks and memories | Verify daylight-saving boundaries, overnight play, repeated timestamps, absent durations and replacement with orphaned overrides. |
| 10 · Goals | Challenge builder, fixed and dynamic grids, recurrence, progress, retrospective achievements and tiers | Validate caps, period rollover, evidence links and recalculation after a removed play. Preserve definitions. |
| 11 · Reports | Custom templates, period comparisons, annual Wrapped, posters, collages, yearbooks and downloads | Reconcile exports with UI filters, test redaction and formula safety, omit restricted media and handle partial years. |
| 12 · Release review | Accessibility, performance, data protection, deployment and recovery evidence | Exercise both themes and narrow layouts, profile a large synthetic dataset, redeploy from Git, verify network isolation and restore to a fresh database. |

### Useful checkpoints

- **First private analytics release, after 5.** Import, browse, filter and understand personal activity without external services. Require the deployment, recovery and network checks relevant to this release before using personal data.
- **Deeper analysis, after 9.** Rankings, financial coverage, group history and activity exploration. BGG access can proceed independently. If blocked, ship only local discovery with unavailable attributes clearly marked.
- **Complete analytics scope, after 12.** Verify every selected feature or list remaining limitations explicitly. Full web editing remains a separate future decision.

## Validation strategy

| Level | Evidence to collect |
| --- | --- |
| Unit | Table-driven normalization, currency precision, timezone boundaries, draws, ties, unknowns, H-index and challenge caps |
| Integration | Real PostgreSQL migrations, replacement rollback, concurrent confirmation, persistent preferences, job lease recovery and revision invalidation |
| Browser | Import, cancellation, navigation, filter reconciliation, dashboard editing, both themes, keyboard paths and local report downloads |
| Provider | Synthetic success, malformed, throttled, unavailable and unauthorized responses. Separate opt-in live checks with approved access. |
| Operations | Clean checkout build, second commit rebuild, service restart, storage inspection, database restore and trusted-network isolation |

Keep tests independent of the owner's backup. Construct small synthetic fixtures for complete and incomplete records and a larger generated dataset for performance. Test a new import while an old rating job is running. Record executed, skipped and failed checks separately. A clean build cannot establish host networking or Portainer compatibility.

## Open decisions and evidence gaps

| Resolve by | Question | Safe interim behavior |
| --- | --- | --- |
| Foundation | Which Node, Prisma, PostgreSQL and Portainer versions and host architecture are available? | Pin tested versions and verify local Git builds before declaring the stack deployable. |
| Import | What do unverified scoring codes, rating scales, tag group tokens and collection history values mean? | Preserve source values and show unsupported fields without guessing. |
| Import | How are nonempty source challenges and other export versions represented? | Preserve bounded opaque data and report limitations. Keep custom goals independent. |
| Analytics | Which TrueSkill implementation, parameters, minimum samples and session thresholds give reproducible results? | Version rules, label provisional results and expose exclusions. |
| Enrichment | Which API credentials, fields, caching and artwork rights are available? | Keep network integration disabled until verified. |
| Reports | Which output libraries meet privacy, accessibility and licensing requirements? | Use synthetic report fixtures and local rendering. |
| Future editing | How should phone replacement interact with web edits? | Keep imported records read-only until conflict and export rules are agreed. |

Update the relevant specification and tests whenever a proposed rule changes. Preserve the distinction between observed export behavior and product choices. Do not add real backup data, credential values or production dumps to documentation.
