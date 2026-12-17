# BG Stats web companion

**Planning baseline · single user · desktop first · English**

Keep logging games in the Android app. Export a full BG Stats JSON backup, review it on the home server, and replace the web library when ready. Explore the results from a desktop browser. Every important statistic should lead back to the plays that explain it.

## Reading guide

| Document | What to look up |
| --- | --- |
| [Architecture](ARCHITECTURE.md) | Runtime boundaries, requests, jobs and failure recovery |
| [Database design](DATABASE_DESIGN.md) | Keys, relationships, replacement and retention |
| [Import format](IMPORT_FORMAT.md) | Observed export fields, validation, compatibility and synthetic tests |
| [Design system](DESIGN_SYSTEM.md) | Navigation, themes, dashboard layout and accessibility |
| [Analytics](ANALYTICS.md) | Definitions, eligibility, examples and edge cases |
| [BGG integration](BGG_INTEGRATION.md) | Metadata, access prerequisites, cache and discovery |
| [Deployment](DEPLOYMENT.md) | Portainer Git stack, configuration, updates and restore |
| [Roadmap](ROADMAP.md) | Delivery order, acceptance tests and open decisions |

These documents describe the target product. See the [README](../README.md) for current capabilities. The product choices below are agreed. Technical details such as table names, defaults, thresholds, endpoint paths and delivery boundaries are proposals unless identified as confirmed. Export observations describe one format sample. They do not establish an official BG Stats specification or API contract.

## Product boundaries

| Confirmed choice | Consequence |
| --- | --- |
| Personal tool on a trusted private network | No login, accounts, social profiles or public sharing service. Every visitor with network access can read and replace data. |
| Desktop web app | Responsive browser UI. No PWA or mobile installation workflow. |
| Android is authoritative initially | Imported records are read-only. Corrections happen on the phone and arrive with the next backup. |
| Full replacement on confirmation | Absent source records disappear. Keep web preferences, custom work and permitted BGG cache separately. No incremental merge or import version browser. |
| Comprehensive analytics and customization | Start with useful defaults. Preserve saved views and make exclusions visible. |
| Local build on Docker Standalone | Portainer pulls the Git repository and builds the application. PostgreSQL runs privately. No application image publication pipeline. |

Future web editing, play logging and collection management require an explicit resolution of edit ownership, reimport conflicts and export compatibility. They are outside the initial analytics releases. No direct BG Stats Cloud sync is assumed.

## Core journeys

1. **First visit.** Show an import action, expected file type and privacy notice. A new user can cancel a preview without creating a library.
2. **Refresh.** Preview counts, source version, export date, warnings and replacement impact. Confirm explicitly. Show when the current snapshot was imported, which calculations are ready and whether enrichment is available.
3. **Explore.** Pick a period and player, open a dashboard chart, see the matching plays, inspect a score sheet and return without losing filters.
4. **Choose a game.** Filter owned titles by group size and available time. Explain suggestions and let the user include games with unknown attributes.
5. **Review a year.** Compare equivalent periods, inspect milestones, create a retrospective and preview an anonymized export before saving locally.

## Feature inventory

| Area | Expected behavior |
| --- | --- |
| Dashboard | Curated defaults, multiple named layouts, add/remove, drag, resize, per-widget filters, reset and drill-down. |
| Games | One library with all, owned, played, unplayed, previously owned, wishlist, want to play, expansions and favorites. Switch between grid, list, table and shelf. Filter on play history, ratings, ownership and available metadata. |
| Game detail | Overview, plays, statistics, scoring, players, roles and factions, expansions, records and collection copies. Show scoring breakdowns and learning trends where possible. |
| Collection Insights | Separate analysis of ownership, acquisition, editions, unplayed games, spending, cost per play/hour, utilization, composition, neglected titles and highly rated underplayed titles. |
| Plays | Table, cards, timeline, sessions and calendar. Include notes, expansions, teams, standings, roles, first plays and available rating changes. Recompute summary on filter changes. |
| Sessions and locations | Suggest game nights across midnight, allow corrections, display attendance, venues, playtime, individual results and group trends. |
| Players | Personal profile from the export, game history, ratings, records, companions, preferences, rivalries and cooperative performance. Players need no accounts. |
| Rankings and comparisons | Traditional and adjusted metrics, per-game TrueSkill, team results, experimental overall ratings, comparison charts, pairwise matrix and sample thresholds. |
| Statistics | Cross-game trends, activity, scoring variation, records, player counts, cooperative outcomes, expansion and starting-position comparisons. |
| Calendar | Week, month, year, heatmap and lifetime views. Include streaks, anniversaries, seasonal patterns and On This Day. |
| Challenges | Fixed or dynamic goals, classic grids, conditions, custom periods, recurring goals, retrospective progress, expected pace and history. |
| Achievements | Automatic retrospective unlocks, category and tier, progress, unlock dates and evidence. Keep distinct from self-defined goals. |
| Reports | Weekly through lifetime periods, games, players, groups, collections and custom templates. Include annual Wrapped slides, posters, collages and printable yearbooks. Export PDF, CSV, Excel, PNG and SVG where appropriate. |
| Discover | Explainable play and purchase suggestions, weighted random picker, designer exploration and community comparisons subject to available data. |
| Import and settings | File preview, current import status, data quality, enrichment controls, theme, regional formats and saved preferences. |

## Requirements across pages

- Apply global date, game, player and location filters where meaningful. Include player count, participation mode, result, duration, roles, expansion and notes filters on relevant screens. Support saved combinations.
- Show coverage and sample size. Distinguish missing data, zero, pending calculations, empty filters and disabled integrations. An unavailable integration must leave imported data browsable.
- Default exports to private local downloads. Offer pseudonyms and removal of identifying notes, locations and images. Preview what remains. Never upload reports automatically.
- Treat backup contents as private and untrusted. Keep source files, screenshots of real data, identifiers, credentials and production database dumps out of Git and test fixtures.
- Support keyboard navigation and readable chart alternatives. Preserve user context across detail views and browser navigation.

## Release evidence

Use invented records to demonstrate a clean first import, a failed replacement with an intact library, a second successful replacement that removes stale data, and an unchanged saved layout. Reconcile dashboard counts against filtered detail rows. Exercise the same journeys with outbound networking disabled and after a stack redeploy. See the [milestone checks](ROADMAP.md) for the full sequence.
