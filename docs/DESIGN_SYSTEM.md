# Design system

A dense, calm analytics workspace. Desktop comes first, but phone and keyboard must work. The covers give the color. Use space and alignment before decoration.

## Colors and type

- Five themes: Dark, Light, Ember, Lagoon and Sand. The colors are variables in `src/app/globals.css`. Never write a fixed color in a component, and check each change in all themes.
- `--accent` is for text and focus, `--brand` for filled controls and chart marks, `--brand-ink` for text on `--brand`. `--period-then` is only for the compared period.
- Text contrast is at least 4.5:1. Do not show meaning with color only.
- The font is Geist Sans. Icons are from Lucide.
- The logo exists in four files: `logo.tsx` (theme colors), `icon.svg`, `favicon.ico` and `apple-icon.png`. If you change one, change all.

## Where things go

- **Do not add a main page for a new feature.** Add a tab to the page that owns the data. The tabs are in `src/app/use-navigation.ts`.
- The page of a game, player or location answers questions about that one thing. **Insights** compares things.
- A number opens the plays behind it.
- Back restores the filters, sort, page and scroll position. Never put names or notes in the URL.
- **Insights › Overview** and **Reports** have their own period controls. The period and filters of the header do not show there.

## Use these components

| For | Use | Note |
| --- | --- | --- |
| Tabs, figures, empty states, breadcrumbs | `src/app/ui/index.tsx` | |
| Table of statistics | `DataTable` in `ui/table.tsx` | Sorts by column. Rows without a value are always last. |
| Select | `TableSelect` in `ui/select.tsx` | Forms, dialogs, the header period and the Home bar use native selects. |
| Data below a chart | `ChartTable` in `ui/chart-table.tsx` | Every line or bar chart needs it, for keyboard and screen reader users. |
| Player name or picture | `PlayerName` and `Face` in `avatar.tsx` | Show the picture everywhere that the name shows. |

## Details

- Show whole covers, without cropping. Without a cover, show the generated art.
- A block without data does not show on a game page.
- An empty state says why it is empty and gives the next action, such as "clear filters".
- Show 0 only when the value is known to be 0.
- Before an action that replaces or deletes data, say what is lost and what stays.
- After a dialog closes, focus goes back to the button that opened it.
