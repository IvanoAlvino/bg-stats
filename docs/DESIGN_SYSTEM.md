# Design system and interaction guide

[Product requirements](PRODUCT_REQUIREMENTS.md) · [Analytics](ANALYTICS.md)

## Direction

A desktop-first analytics workspace with prominent cover artwork. Deep navy surfaces, restrained borders, clear type and vivid chart series give the games visual emphasis. Use five themes: Dark and Light (violet), Ember (warm charcoal, orange-coral), Lagoon (deep teal, cyan) and Sand (warm cream, terracotta). Sand shares the light style rules. Prefer alignment and whitespace to decoration. Reserve gradients for selected highlights and retrospective slides.

## Proposed tokens

| Role | Dark | Light |
| --- | --- | --- |
| Canvas | `#0B1120` | `#F8FAFC` |
| Navigation | `#0F172A` | `#FFFFFF` |
| Panel | `#151F32` | `#FFFFFF` |
| Decorative divider | `#243047` | `#E2E8F0` |
| Main text | `#F1F5F9` | `#0F172A` |
| Secondary text | `#94A3B8` | `#475569` |
| Accent | `#6366F1` | `#4F46E5` |
| Positive | `#10B981` | `#047857` |
| Warning | `#F59E0B` | `#B45309` |
| Negative | `#F43F5E` | `#BE123C` |

Use these as starting values. Test each foreground/background combination, especially accents and button labels. Use separate high-contrast focus and input borders. Normal text needs 4.5:1 contrast, large text and meaningful controls 3:1. Convey semantic meaning with words, symbols or patterns alongside color.

Use locally served Geist Sans, with tabular figures and selective Geist Mono for numeric comparisons. Proposed sizes are 14–16 px body text, 20 px section headings and 28–36 px major values. Use 4 px spacing increments, 16–24 px panel padding and 12 px panel corners. Use Lucide icons with accessible labels.

## Shell and navigation

- The logo is a map pin with a die. In the sidebar it uses the brand colors of the theme (`src/app/logo.tsx`). The browser tab icon has fixed colors (`src/app/icon.svg`, with `favicon.ico` and `apple-icon.png` made from it). If you change the shapes, change all four files.
- Collapsible sidebar with seven main pages: **Home**, **Plays** (history, sessions), **Games** (library, library statistics, cost statistics), **Players** (directory, rankings, groups), **Locations**, **Insights** (overview, head-to-head, co-op, conditions) and **Discover** (play, buy, designers). **Reports** and **Settings** sit in the bottom group. The tab list for each page is in `sections` in `src/app/use-navigation.ts`.
- One place for each question. An entity page (game, player, location) answers questions about that entity. **Insights** answers questions across entities. Do not add a top-level page for a new feature: add a tab to the page that owns the data.
- Entity pages belong to their list page in the sidebar. A game page highlights **Games**. A player page highlights **Players**. A location page highlights **Locations**. A play page highlights **Plays**.
- Use the shared components in `src/app/ui`: `SectionTabs`, `StatRow`, `EmptyState` and `Crumbs`. Use `Table` from `src/app/analytics/shared.tsx` for data tables.
- **Reports** also has its own controls in one row; the header Period and Filters do not show there.
- **Insights › Overview** has its own controls in one row below the tabs: the period (Month, Year, All, Custom) with arrows to step a month or a year, and a games filter. The header Period and Filters do not apply to this tab and do not show there. The selection stays when the user goes to another page and comes back.
- Header contains page title, global search, period, filter summary and relevant page actions. Search distinguishes games, players and locations. Keep last import and calculation status easy to find.
- Use breadcrumbs and browser history. Preserve active filters, table sorting, view, pagination and scroll position when returning from detail pages. Keep sensitive names and notes out of shareable URLs.
- At compact widths collapse navigation to a drawer and stack panels. Allow tables to scroll inside a labeled region. Keep touch and keyboard access even though desktop is primary.

## Dashboard layout

Proposed desktop grid has 12 columns, reducing to six and then one. Save responsive positions per named layout. Keep a predictable reading and keyboard order.

| Row | Default contents | Desktop span |
| --- | --- | --- |
| 1 | Plays, unique games, recorded playtime, personal win rate | 3 each |
| 2 | Companions, H-index, first recorded games, mean duration | 3 each |
| 3 | Activity trend and most played covers | 8 + 4 |
| 4 | Calendar heatmap | 12 |
| 5 | Frequent players and collection utilization | 6 + 6 |
| 6 | Recently played cover strip | 12 |
| 7 | Personal highlights and On this day | 6 + 6 |
| 8 | Recent plays table | 12 |

**View mode** supports filtering and drill-down. Selecting a metric opens its exact supporting population. A pinned widget filter overrides the corresponding global dimension and visibly labels the exception. A current collection metric should explicitly indicate when a historical period does not apply.

**Edit mode** works on a draft. Add widgets from a categorized library, configure, reorder, resize, hide or remove them. Provide buttons for keyboard movement and resizing. Save, cancel or reset with confirmation. Support named layouts and duplicate layout. Reconcile missing references after import without deleting saved configuration.

## Page patterns

- **Library** — cover grid, shelf, compact list and configurable table share one filter state. Fit whole covers without cropping. Provide a stable fallback with title and year. Keep meaningful actions accessible without hover.
- **Game** — cover and identity header with ownership status, your BGG rating (the import value divided by 10) and the BGG figures. The header also holds the link to the game on BGG, an info button that opens the BoardGameGeek dialog (ranks, ratings, complexity and the match correction in a closed disclosure) and an Expansions button that opens the list of the expansions used. A stat row with lifetime figures: plays, last played, price (with the cost per play as caption) and a donut of the plays for each number of players. A slice selects that number of players. Then the tabs Overview and Plays. Overview starts with the statistics, which obey the global filters and the score filters (number of players, board, variant, expansion): the Results table with the views Player, Role and Player + Role, the score summary as bars (top, highest losing, average winning, average, lowest winning, lowest) with the average time, the recent plays next to the score summary, and the score history as a line chart. An icon in the score summary opens the scoring categories dialog (min, min won, avg, avg won, max lost, max). The Plays tab shows the same score filters and lists the plays in them, so it agrees with the recent plays card. Below the statistics on Overview are the lifetime cards: your record, your copies with their costs, the players at the table, recent plays and, for an expansion, the games it was used with. A block without data does not show.
- **Selects** — a select uses `TableSelect` (`src/app/ui/select.tsx`): a button with the label and the chosen value that opens a menu of rows, in one or more tabs. When the choices are sets of plays (board, variant, expansion, role), each row also shows the average time and the number of plays, and "All" is the first row. A sort select shows the sort icon and only the names. The arrow keys, Home and End move between the rows, Enter or Space selects. A list with more than ten rows has a search field, a shorter list goes to the row that starts with the typed letters. The menu stays inside the screen. Selects in forms and dialogs, the header Period and the Home bar stay native selects.
- **Avatars** — where a player name or a player initial shows, also show the picture of the player when the player has one: `PlayerName` and `Face` in `src/app/avatar.tsx`. `LinkTo` for players, the player bubbles and player selects do this already. A player without a picture keeps the name or the colored initial. Text-only places (titles, tooltips, chart labels, files) show only the name.
- **Tables** — a table of statistics uses `DataTable` (`src/app/ui/table.tsx`). A click on a column header sorts the rows, a second click reverses the order, and a row without a value is always last. Numbers start with the highest value, text starts with A. Tables with pages and their own Sort control (library, copy costs, acquisitions, report preview) and layout tables (matrices, score sheets) do not use it.
- **Player** — identity header with win rate, then the tabs Overview, Games (win rate for each game), Opponents (head-to-head summary) and Plays. Overview has a By year table when the history has two or more years: plays (a link to the plays of that year), games, playtime and win rate. A location has the same table without the win rate.
- **Directories** — each row of Players and Locations shows the number of games, the last play and the number of plays; a player also shows the win rate. Sort by plays, last played, win rate (players) or name. A phone shows only the number of plays.
- **Play** — time, venue, game, participants, standings, roles, notes and score breakdown. The pop-up has Newer play and Older play at the end, also on the Left and Right keys, when the play is one of the plays of the page. Render uncertain ranks and missing scores distinctly. Show links to session, game and people.
- **Charts** — line charts for change, box plots and histograms for distributions, heatmaps for pairwise results and activity, scatter plots for relationships and stacked bars for contributions. Label axes, units, sample sizes and excluded records. Below a line or bar chart, **Show as table** (`ChartTable` in `src/app/ui/chart-table.tsx`) opens the data as a table. Each row has a button that opens the same plays as a click on the chart. Keep player colors stable by UUID with labels.
- **Import** — select or drop a file, review replacing and retained data, acknowledge destructive changes, confirm, then show source readiness separately from calculations and enrichment. Keep the existing library available after errors.
- **Reports** — one row of controls: the format (Wrapped, Poster, Data), the period (a year with arrows, or All; Wrapped is always one year), three theme swatches, the Share-safe switch and the downloads at the end. A year compares with the same days of the year before. Wrapped shows one slide with a strip of the slides below it and a full-screen Present mode. Poster is one sheet. Data has a tab for each table, with the cover or the player picture before each name. Slides and posters embed covers (through `/api/covers`, which reads only BGG cover addresses) and player pictures as data, never as an address. Share-safe uses player aliases and removes locations and player pictures. Downloads: PDF and PNG for slides and posters, CSV of the open tab and Excel for data. Never make a private link public.

## States and preferences

Distinguish first import, no matches, missing measurements, insufficient sample, pending computation, external service unavailable and failed request. Provide the appropriate action such as clear filters, inspect exclusions or retry. Use a visible zero only for known zero values.

Proposed editable defaults are dark theme, DD/MM/YYYY, 24-hour time, Monday week start, Europe/Rome, EUR, comma decimals and period thousands grouping. Preserve imported titles by default. Display formatting cannot alter a stored currency, score or date.

Verify keyboard-only import and dashboard editing, visible focus, screen-reader chart summaries, reduced motion, all themes, 200% zoom, narrow screens and long titles. Restore focus after drawers and dialogs close.
