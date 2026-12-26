# Design system

A dense, calm analytics workspace on the desktop, and an app for one thumb on the phone. Both must work with a keyboard and a screen reader. The covers give the color. Use space and alignment before decoration.

## Colors and type

- Five themes: Dark, Light, Ember, Lagoon and Sand. The colors are variables in `src/app/globals.css`. Never write a fixed color in a component, and check each change in all themes.
- `--accent` is for text and focus, `--brand` for filled controls and chart marks, `--brand-ink` for text on `--brand`. `--period-then` is only for the compared period.
- Text contrast is at least 4.5:1. Do not show meaning with color only.
- The font is Geist Sans. Icons are from Lucide.
- The logo exists in `logo.tsx` (theme colors), `icon.svg`, `favicon.ico`, `apple-icon.png` and the three files in `public/icons/`. If you change one, change all.

## Where things go

- **Do not add a main page for a new feature.** Add a tab to the page that owns the data. The tabs are in `src/app/use-navigation.ts`.
- The page of a game, player or location answers questions about that one thing. **Insights** compares things.
- A number opens the plays behind it.
- Back restores the filters, sort, page and scroll position. Never put names or notes in the URL.
- **Insights › Overview** and **Reports** have their own period controls. The period and filters of the header do not show there.

## Phone

- The content changes at 760 px. The bottom bar and the sticky bar also show on touch screens up to 1000 px. The queries are in `src/app/ui/use-phone.ts` and in the CSS files. If you change one, change all.
- CSS makes the phone layout. Use `usePhone()` only when the phone needs different markup.
- `mobile.css` has the bars and the panels. The phone rules of a page are at the end of the CSS file of that page.
- **Bottom bar:** Home, Plays, Search, Games and More. A new page goes in More (`src/app/pages.ts`).
- **Context pill:** it shows the period and the number of filters. It replaces the Period and Filters controls of the header.
- **Panels:** each dialog and each `TableSelect` opens from the bottom. Use `Modal`. Do not make a menu that floats over the page.
- **Tables:** `DataTable` becomes a list that shows one value at a time. For a `Table`, set `stacked` and give each cell a `data-label`. Only the score sheet and the opponent matrix scroll sideways.
- No action can depend on hover. Each swipe has a button that does the same.
- A control is at least 44 px high, or 36 px in a group. The text of a field is 16 px, because iOS zooms in on smaller text.

## Use these components

| For | Use | Note |
| --- | --- | --- |
| Dialog | `Modal` in `ui/modal.tsx` | A panel at the bottom on a phone. |
| Tabs, figures, empty states, breadcrumbs | `src/app/ui/index.tsx` | |
| Table of statistics | `DataTable` in `ui/table.tsx` | Sorts by column. Rows without a value are always last. The first column is the name. |
| Select | `TableSelect` in `ui/select.tsx` | Forms, dialogs, the header period and the Home bar use native selects. |
| Data below a chart | `ChartTable` in `ui/chart-table.tsx` | Every line or bar chart needs it, for keyboard and screen reader users. |
| Player name or picture | `PlayerName` and `Face` in `avatar.tsx` | Show the picture everywhere that the name shows. |

## Details

- Show whole covers, without cropping. Without a cover, show the generated art.
- A block without data does not show on a game page.
- An empty state says why it is empty and gives the next action, such as "clear filters".
- Show 0 only when the value is known to be 0.
- Offline, the app is read-only. Disable a control that saves to the server with `useOffline()`. Filters and reports must continue to work.
- Before an action that replaces or deletes data, say what is lost and what stays.
- After a dialog closes, focus goes back to the button that opened it.
