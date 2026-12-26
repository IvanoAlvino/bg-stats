# Installable app with an offline library

Status: approved on 2026-12-26.

## Intent

Open Game Night Atlas from the home screen as an app, and read the library without a connection. Download the library again only when it changed.

## Approaches

- **A. Cache the loaded page (selected).** A service worker keeps the last page, which contains the library. A version check finds changes. This is a small change, and the statistics stay the same offline.
- **B. Separate library store.** A new API and IndexedDB. A cleaner split, but it changes how the full app starts.
- **C. Raw BG Stats JSON in the browser.** It loses pictures, dashboards and corrections, which are only in the database.

## Design

- **Open:** show the cached page immediately, online or offline.
- **Check:** on open and on return to the app, ask the server for the version. It covers the import revision, settings, dashboards, pictures and the app build. The app ignores saved session corrections, so they are not part of it.
- **New version:** download in the background, then show "New data available" with a Refresh button. Never reload by itself.
- **Own changes:** after a save or an import, update the cached copy without a message.
- **Offline details:** after each import, download all score sheets and notes. Keep covers and player pictures after the first view.
- **Offline:** read-only. Show "Offline" with the date of the data. Disable import and edits.
- **Install:** manifest, icons, and a status bar color for each theme.
- **Privacy:** Settings has "Remove offline data".

## Limits

- It needs HTTPS (or localhost). Without it, the app works as before.
- The live BGG catalog, and report covers that are not cached, need a connection.
- No offline edits, no queue of changes, no push notifications.
- A new BG Stats export still needs an import.

## Left to the builder

File layout, cache names, the form of the version, and the words of the messages.
