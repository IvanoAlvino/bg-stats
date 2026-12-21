# Reports rework

## Intent

Reports was the last page that the app rework did not touch. It had five formats, a theme select, a compare select, a Sections disclosure, three privacy checkboxes, saved templates and six download buttons. Its selects were native selects that kept the focus after a click. It showed no covers and no player pictures. The goal is a page with fewer choices, real pictures and the same controls as the rest of the app.

## Decisions (by the user)

- Keep three formats: **Wrapped**, **Poster** and **Data**. Remove Collage and Yearbook.
- Covers and player pictures show **on screen and in the exported files**.
- **Remove saved templates**, with their API route and their database table.
- Privacy is **one Share-safe switch**.
- Show the picture of a player next to the name **everywhere in the app**.

## Approaches

1. Restyle the current page and keep all options. Small change, but the page stays complex.
2. **Three formats with one row of controls (chosen).** Each format answers one need: a year story, one sheet to share, tables for spreadsheets.
3. Two formats only (Wrapped and Data). Simplest, but no single sheet to share.

## Design (calls made by Claude)

- One row of controls, like Insights › Overview. The header Period and Filters do not apply on Reports.
- Period: a year with arrows, or All. Wrapped is always one year. The default year is the last year with plays.
- Comparison is automatic: a year compares with the same days of the year before; All has none.
- Theme: three swatches. Data has no theme.
- Data: a tab for each table, no sections and no PDF. CSV of the open tab, Excel of all tables.
- Wrapped: one slide with a strip of the slides below; Present opens full screen.
- Downloads: PDF and PNG for Wrapped and Poster.
- Share-safe (default off): player aliases, no locations, no player pictures. Game titles always show.
- Exported pages embed pictures as data URLs. BGG covers load through `/api/covers`, which reads only `https://cf.geekdo-images.com`. Covers follow Settings › Show BGG cover images.

## Non-goals

- The native selects on other pages (Purchases, Discover, Insights › Overview) stay for now.
