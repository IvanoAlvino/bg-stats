# BG Stats

Personal dashboard for exploring a BG Stats Android JSON export. Built with Next.js, TypeScript, PostgreSQL and Prisma for a trusted home network.

## Import a library

1. Choose **Open backup → Import to server** and select or drop a full Android BG Stats JSON export, up to 32 MiB. This sends the file to your server for validation.
2. Review incoming and saved counts, the date range, data coverage and warnings. Cancel to leave the saved library untouched.
3. Choose **Confirm import** within 15 minutes. For subsequent imports, check the replacement box and choose **Replace library**. The browser sends the same file again. The server verifies its digest and rejects expired or superseded previews.
4. The dashboard reloads with the saved library and selects your player from the export. Open **Last import** to review coverage later. Games played and players on the dashboard count participation, so they can be lower than the full library counts.

**Full replacement.** Each successful import replaces the previous imported records in one transaction. Preferences, dashboards, favorites, BGG matches, session corrections, web challenges, report templates and saved filters survive. A failed transaction leaves the previous library intact. Keep your original JSON files separately. To undo a successful replacement, import your previous file again.

**Browser only** is still available under **Open backup**. It previews plays locally without sending the selected file. Closing the preview or refreshing returns to the saved library, or to sample data before the first import.

The server stores normalized game, copy, player, location, play, expansion, result and score sheet records, plus selected metadata and the latest summary. This includes private notes and purchase details when present. There is no stored copy of the source file.

## Find your way

The sidebar has seven main pages. Each page has tabs below its title.

| Page         | Tabs                                                                | Use it to                                               |
| ------------ | ------------------------------------------------------------------- | ------------------------------------------------------- |
| **Home**     | —                                                                   | See your customizable dashboard.                        |
| **Plays**    | History · Calendar · Sessions · Locations                           | Find plays by list, by date, by game night or by place. |
| **Games**    | Library · Utilization · Copies & costs · Acquisitions · BGG matches | Browse the collection and see how much you use it.      |
| **Players**  | Directory · Rankings · Groups                                       | Find people, ratings and regular groups.                |
| **Insights** | Win rates · Head-to-head · Scores & records · Co-op · Conditions    | Compare results across players and games.               |
| **Goals**    | Challenges · Achievements · Streaks                                 | Follow your targets.                                    |
| **Discover** | Play · Buy · Designers                                              | Choose what to play or buy.                             |

**Reports** and **Settings** are at the bottom of the sidebar.

Common questions:

- **Win rate of every player for one game:** open the game, then the **Players** tab. Or use the game's column in **Insights › Win rates**.
- **Win rate of one player for every game:** open the player, then the **Games** tab. Or use the player's row in **Insights › Win rates**.
- **One player against another:** open the player, then **Opponents**. Select an opponent to open **Insights › Head-to-head**.

## Customize the dashboard

- Choose **Edit dashboard**. Create a named layout or duplicate an existing one. Add widgets from the library, use a widget’s settings to rename it or pin filters, and hide or remove widgets you no longer want. **Save layout** commits the draft. Cancel discards it. Reset restores the default widgets in the selected draft.
- Drag rows or use the arrow buttons to reorder widgets. The width selector works with a keyboard. Desktop, tablet and phone have independent ordering on grids of 12, 6 and 1 columns. Visibility, names and pinned filters apply to all screen sizes. The dashboard supports up to 12 layouts and 32 widgets per layout.
- **Choose filters** starts from the current filters. Clear the fields that should follow the dashboard. Each pinned selection overrides just that category. To pin only a game, reset the widget filters, choose a game and select **Pin filters**. If an import removes the game, its widget stays in place and shows a missing-record notice until the same UUID returns or you change the pin.
- Choose **Compare** with a bounded period. **Previous period** compares complete calendar years or previous months with their calendar predecessors. Other ranges use the preceding equal number of days. **Last year** shifts the dates back one year and clamps leap days. Key figures show the baseline and absolute difference. Win rate changes use percentage points.
- Choose a key figure, baseline, chart point or active calendar day to see its supporting plays. **Explore by period** provides keyboard access to the chart. The calendar shows up to the last 366 days in scope. Back restores the dashboard filters. A play selected from the recent list opens its details directly.
- Playtime and mean duration include only positive recorded minutes. Personal figures use the identified profile from the export. New games use the first recorded personal play across the entire backup. Win rate uses resolved individual competitive appearances, counts a shared win once and excludes solo, team, cooperative, NPC and ambiguous outcomes. See the [analytics rules](docs/ANALYTICS.md).
- Layouts, the selected dashboard and the comparison choice persist on your server. Sample data uses a separate workspace. Browser-only previews keep changes in the tab until the preview closes. If another tab saves first, reload before editing again.

## Insights

Open **Insights**. Your existing library works after redeploying. No new environment settings or backup upload are required.

- **Win rates** shows a matrix of players and games. Each cell shows the win rate and wins / appearances for individual competitive plays. Pale cells have fewer than 3 appearances. Select a cell to see its plays. Select a name to open the player's **Games** tab or the game's **Players** tab. Use **Games as rows** to turn the matrix. Team results and exclusion reasons are below the matrix. Adjusted wins show how much win credit a player earned above or below an equal share.
- **Players › Rankings** replays eligible plays of the selected game through the end date, including earlier history and opponents outside other filters. Five rated appearances qualify by default. Change the minimum in this view to adjust which players are provisional. Choose the game with the **Game** selector. Choose a player for rating history or **Show rating changes** inside a play. Overall ratings use a separate experimental model across games.
- **Head-to-head** compares finishing places in ranked meetings on opposing sides. The matrix shows the ten most active participants plus the selected pair. Use either selector for other players. Open the meetings to check the results.
- **Scores & records** separates scoring formats within one primary game. Select a format and player to see distributions, a score timeline, category averages, winning margins and records. Saved category rows load on demand for the game. Browser-only previews calculate them locally.
- **Co-op** counts missions once and breaks down success by game, party, board and roles. An unknown outcome interrupts a streak. All-false winner flags alone leave the outcome unknown.
- Views that need one game (**Scores & records**, **Players › Rankings**) have a **Game** selector. It starts with the game of the global filter when that filter has exactly one game. Otherwise it starts with the most played game. The same score view is in the game page's **Scores** tab.
- **Conditions** compares results by player count, starting position, seat, role, board, expansions, experience or month. The [calculation rules](docs/ANALYTICS.md) explain sample sizes and eligibility.

## Collection usage

Open **Games** and choose **Utilization**, **Copies & costs** or **Acquisitions**. **Utilization in Games** on the dashboard utilization widget carries its filters into the page. The existing backup works as soon as the stack is rebuilt.

- **Utilization** starts with currently owned copies. Switch to previously owned copies or both groups. A title can be both a base game and an expansion. Multiple editions count once toward utilization. A play using an expansion gives both titles a use.
- Select a group in **Utilization** to see its titles. The list compares play activity within your filters with lifetime usage. **Never played** means there is no recorded use in the active history. **Inactive** includes previously played titles with a gap of at least 365 days by default. Change the number of days in that view.
- **Highly rated, underplayed** starts with the top quarter of positive game ratings in the selected inventory, including ties. Adjust the maximum lifetime uses from its default of five. This avoids assuming a particular rating scale.
- **Copies & costs** shows spending and price coverage by edition. Filter by currency, missing information or linked plays. Monetary sorts group by currency. Select a copy to see its edition details or its linked play count to see the supporting plays. Cost per play uses every linked play. Hourly cost uses only positive recorded durations. Both use full history, even when viewing a short period.
- **Acquisitions** groups recorded acquisition dates by year or month within the selected period. Select a period to inspect those copies. Copies without dates stay outside the timeline. This chart cannot establish historical ownership.
- The global game filter limits the inventory. Other play filters affect utilization and activity. Purchase totals stay in the recorded currencies. A missing amount is unknown, an explicit zero is free, and a price without a currency is excluded from spending totals.

## Discover

- **Play** starts with owned games. Enter the number of players and minutes available. Use **Filters** to select participants and a period for the play history. Suggestions explain why they fit and link to the plays behind the recorded average. The time limit uses the longest listed duration. **Include unknown details** admits missing information while keeping known limits in force.
- **Include expansions** checks for an owned base game previously played with the expansion. If there is no recorded pairing, also select **Include unknown details** and check compatibility yourself.
- **Pick at random** gives every match an equal chance in **Uniform** mode. **Weighted** favors higher scoring suggestions and reduces the chance of a match with missing details.
- **Buy** suggests unowned games already present in the backup. Narrow it to the wishlist or look for shared designers with favorites. Games with the same BGG ID as an owned game are excluded. **Designers** groups credited titles and opens filtered Play or Buy suggestions.
- **Edit match** in the **BoardGameGeek** panel on a game's **Overview** tab, or in **Games › BGG matches** for all titles, corrects a public game ID, unlinks a game or restores the imported ID. Corrections stay on the server and follow the source game UUID across replacements. Sample data and browser-only previews use imported details only.

## BoardGameGeek covers and ranks

bg-stats does not need a BGG API key for covers, ranks and ratings.

- **Covers.** Your BG Stats export has a BGG image link for each game. Your browser loads the covers from BGG's image server (`cf.geekdo-images.com`). bg-stats ignores links to other hosts. If an image does not load, the game shows its generated art. To keep every request on your server, clear **Settings › Show BGG cover images**.
- **Ranks and ratings.** Sign in on BGG and download the daily rank file from [boardgamegeek.com/data_dumps/bg_ranks](https://boardgamegeek.com/data_dumps/bg_ranks). Upload the ZIP or the CSV in **Settings › BoardGameGeek data**. bg-stats reads the date from the file name, or asks for it. A newer file replaces the current data. An older file is refused. Each upload adds a point to the rank history of your games. The data stays when you import a new backup.
- The game page shows the BGG rank, average rating, number of ratings, category ranks and the earliest recorded rank. **Games › Library** has the **BGG rank** and **BGG average** columns and the **BGG rank** sort. **Games › BGG matches** shows the rank for each title. A manual match changes which BGG row a game uses.
- Live BGG access (weight, mechanics, categories) is still disabled. It needs an approved BGG application. See [BGG integration](docs/BGG_INTEGRATION.md).

## Plays, groups and streaks

- **Plays › Calendar** opens on your latest matching play. Choose Week, Month or Year, or select Lifetime to see every active year across all periods. Other filters still apply. The heatmap shows plays, distinct games or recorded minutes. Choose an active date or a lifetime month to see the plays behind it.
- **Plays › Sessions** suggests game nights, including those that cross midnight. It groups consecutive plays at a known common location with a shared identified player and at most 90 minutes between plays. Search and filters select whole sessions. **View session** in play details opens the corresponding game night.
- **Split here**, **Join previous** and **Exclude** correct a suggestion. Excluding a play affects only sessions. Use **Reset correction** to return to automatic grouping. Server corrections follow the source play IDs across replacements. **Corrections needing review** lists inactive corrections when a play disappears or a joined pair stops being consecutive. Sample and browser-only changes are temporary.
- **Players › Groups** shows exact lineups, attendance, individual results, cooperative outcomes and monthly trends. To follow a regular group with guests, select the core players in Filters and check **Include other players**. This switches player matching to All.
- **Goals › Streaks** shows current and longest runs of active days, weeks, months and personal wins. Select a count for the supporting plays. The weekday and month charts summarize the filtered history.
- **On this day**, below the calendar, shows earlier plays and first recorded game anniversaries for the same month and day across years. Use the date picker to look back on a birthday or game night. The non-date filters still apply.

See the [activity rules](docs/ANALYTICS.md#activity) for how missing times, daylight saving and uncertain outcomes are handled.

## Goals

1. Open **Goals → New challenge**. Choose a fixed grid to select specific games, or a dynamic grid to let your most played games fill the rows. For example, a 10 × 10 requires ten games with ten plays each. You can also target total plays, distinct games, active days or minutes.
2. Set a date range with **Once**, or repeat **Monthly** or **Yearly**. The first period starts on your chosen date. Subsequent periods follow calendar months or years. Use **Play conditions** for players, venues, play mode, player count or duration.
3. Save the challenge. Earlier plays count automatically, including plays from before you created it. Use the date arrows to review earlier periods and **View credited plays** to inspect the evidence. Editing recalculates past periods too. Deleting a challenge leaves the plays intact.
4. Open **Achievements** for automatic Bronze, Silver and Gold awards. Choose an unlock date to see the plays that earned that tier. Personal achievements use the player profile from the export.

Each challenge uses its own conditions independently of the dashboard filters. **Challenge pace** appears in the default dashboard. For a saved layout, choose **Edit dashboard → Add widget → Personal → Challenge pace**. Discover gives extra weight to unfinished games in active grids.

Web challenges persist on the server through replacement imports. Missing titles keep their fixed slots until the matching game UUID returns or you edit the selection. Progress and awards recalculate from the available history. Sample and browser-only changes are temporary. Android challenge data remains separate until its format is verified. See the [scoring rules](docs/ANALYTICS.md#goals-and-achievements).

## Reports

1. Open **Reports** and set the period and filters. Choose **Sections** to include summary comparisons, monthly totals, games, players, groups, current holdings or a play log. The table picker changes the preview and the CSV download. **Excel** puts each selected section on its own sheet.
2. Choose **Wrapped** for slides or **Yearbook** for a printable recap. Both use a calendar year. Use the year selector to switch years. Partial years compare through the same date a year earlier. **Poster** shows the five most played games and **Collage** shows up to sixteen. Both use the selected period and locally drawn illustrations.
3. Review the privacy controls before sharing. Downloads use player aliases, omit locations and show game titles by default. You can hide titles or include names and play locations. Dates, games and combinations of players can still identify people. Notes, prices, photos and imported artwork stay out of reports.
4. Choose **Present** and use the arrow keys to advance or Escape to exit. **All pages** shows a scrollable preview. PNG and SVG save the selected visual page. PDF saves the full document as images on A4 pages. Use Excel or CSV for searchable data and full labels.

**Templates** saves the format, sections, theme, comparison and filters. Load a template to recalculate against the current library with default privacy settings. Enter an existing name to replace it. Server templates survive imports. Sample and browser-only templates last for the current session. Downloads are generated in your browser and never published by the app.

Visual layouts shorten long labels. Each yearbook appendix section shows up to 18 rows. Standard report PDFs allow up to 80 pages. Spreadsheet downloads allow up to 100,000 rows and 16 million characters of table data. Narrow the period or reduce the sections for larger libraries. See [report calculations](docs/ANALYTICS.md#reports).

## Core Explorer

- **Games** includes unplayed titles and expansion-only uses. Switch between grid, list, table and shelf, choose columns in table view, or search for a title, designer or edition. Each collection tab counts distinct titles. Different copies of a game can qualify it for multiple tabs.
- Open a game to see its filtered history, players, locations, score records, roles, expansions and copies. **Copies** shows edition details, original price and currency when available, and plays explicitly linked to each copy. A star adds a game to **Favorites**. Server favorites follow the game UUID across imports. Browser-only favorites disappear when the preview closes.
- **Plays** offers table, card and timeline views. Narrow the history by recorded winner status, first plays, expansion, role or notes. Select **Ignored** to review excluded plays separately. Choosing an expansion in the global game filter includes sessions where it was used. Dashboard totals count each play once and count primary games separately from expansion uses.
- Open a play for standings, team and role information, recorded scores, score sheet and notes. Follow the links to the game, edition, expansion, human participants or venue. **Back** and **Esc** return to the previous view. **Players** and **Locations** can include records with no matching activity via **All records**.
- A dash marks an unknown value. Sheet rows retain their recorded values, including zero. Unassigned cells remain separate and recorded totals take precedence. Saved notes and sheets load when a play opens. If another import has replaced the library, reload to see the new data.
- Artwork uses local illustrations. The app never fetches image URLs or opens device paths from a backup. New imports retain only a count of play photo references. Older imports show photos as unavailable.

## Search and filters

- Press **Ctrl K** or **⌘ K** to search games, players and locations across the library. Use ↑ and ↓, then Enter to open the corresponding detail page. Esc closes the dialog. The current filters stay active. A game with no recorded plays can still appear in search.
- Choose a year, a relative period or **Custom** for an inclusive date range. **Filters** combines games, players, locations, play mode, player count and duration. Any selected game or location can match. For human players, choose **Any**, **All** or **Exact**. Duration ranges exclude plays with no recorded duration. Solo means one human participant.
- Enter an optional preset name and choose **Apply filters**. To reuse a preset, select it in **Filters** and apply. Remove one with × and apply to save the change. Presets use the source UUIDs. A missing selection appears as **Missing record** until it returns or you remove it. Sample presets stay separate. Browser-only previews cannot save presets.
- Use Back and Forward within the tab to return to a previous list, search, page and scroll position. Active filters carry across sections. Reloading resets navigation. Search terms and selected records stay out of the URL.
- **Settings** saves the theme, sidebar, time zone, week start, date, time, number and currency preferences. Wall-clock times from the backup stay local. Timestamps with an explicit offset use the selected time zone. The currency preference leaves original purchase amounts and currencies unchanged.

## Portainer on Docker Standalone

1. Push the repository contents, including the lockfile, migrations and dotfiles, to the branch you intend to deploy. Keep personal exports outside the repository.
2. In **Stacks → Add stack → Repository**, use stack name `bg-stats`, repository `https://github.com/IvanoAlvino/bg-stats`, reference `refs/heads/main` and compose path `docker-compose.yml`. Configure Git credentials in Portainer if private.
3. Set the database password and optionally change the port. No server IP or hostname is required.

| Variable            | Value                                                                                     |
| ------------------- | ----------------------------------------------------------------------------------------- |
| `POSTGRES_PASSWORD` | Required. Generate a unique long random password and keep it stable across redeployments. |
| `APP_PORT`          | Optional. Defaults to `3000`.                                                             |

4. Deploy. Portainer needs local Compose build support. The Docker host must reach Docker Hub, the npm registry and `binaries.prisma.sh` during the build. No custom registry or CI pipeline is needed.
5. Check both containers are healthy. Open `http://<server-lan-ip>:<port>`, switch the theme and refresh. For a redeploy, confirm the build log shows the new Git revision was rebuilt and the theme was retained.

Docker publishes the app on **all host interfaces**. There is **no login**. Restrict the published port to trusted devices with Docker-aware firewall rules. PostgreSQL has no published host port. Keep the stack name and `pgdata` volume when updating. Do not remove the volume to troubleshoot a failed startup. See [deployment and restore](docs/DEPLOYMENT.md).

## Upgrade an existing stack

Use **Pull and redeploy** with a fresh build of `main`. Keep the same stack, database volume and password. Pending database migrations run at startup. Goals and Reports can use an existing server import immediately. Existing server imports, favorites, presets and your theme remain in place. No new environment variables are required.

If upgrading directly from the foundation release, open the backup again to persist it. The previous browser-only preview cannot be recovered from the server.

Only trusted clients should be able to reach the app. Anyone with access can read or replace the saved library. For networks where traffic could be observed, use HTTPS with a trusted reverse proxy.

## Run locally

Copy `.env.example` to `.env`, set `POSTGRES_PASSWORD` and run `docker compose up --build -d --wait`. On the server, open `http://127.0.0.1:3000`. The app also listens on the LAN. The app applies committed migrations before listening. Use `docker compose logs app` for startup diagnostics and `docker compose down` to stop without deleting data.

For development outside Docker use Node 24, npm and a dedicated PostgreSQL 17 database. Set `DATABASE_URL` in `.env`. The CLI reads `.env` directly.

```sh
npm ci
npx prisma generate
npm run db:deploy
npm run dev
```

## Verification

- `npm run build` generates Prisma Client and runs the production build. `npm run typecheck` checks the project after generation.
- `npm test` runs synthetic tests and skips the live stack checks by default.
- `TEST_APP_ORIGIN=http://127.0.0.1:3000 npm test` also checks health, settings validation, origin protection and preference persistence. Run against a disposable stack. The test briefly changes settings and restores them.
- `/api/health/live` checks the web process. `/api/health/ready` checks the migrated settings and library state rows and returns HTTP 503 when storage is unavailable.

For the replacement test, point a local test server at a **fresh, disposable PostgreSQL database** with all migrations applied. Set `TEST_IMPORT_ORIGIN` to its loopback URL and `TEST_IMPORT_DATABASE_URL` to the same loopback database connection string, then run `npm test`. This test writes synthetic records and temporarily adds a failing constraint to verify rollback. It checks correction and report template conflicts and retention through replacement, and exercises the catalog queue with synthetic responses during a replacement. No test needs network access to BGG. Never point it at a personal stack.

See the [import format](docs/IMPORT_FORMAT.md) and [planning index](docs/PRODUCT_REQUIREMENTS.md) for scope and compatibility.
