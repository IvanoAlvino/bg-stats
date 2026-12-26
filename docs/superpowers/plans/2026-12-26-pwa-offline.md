# Installable app with an offline library: plan

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:executing-plans.

**Goal:** Install the app, open the library offline, and download it again only after a change.

**Architecture:** `public/sw.js` keeps the page, the build files, the play details and the images. The page asks the worker to `sync`; the worker compares versions with `/api/offline` and replaces its copy. `src/app/offline.ts` holds the state for React.

**Tech stack:** Next.js 16 manifest route, plain service worker, `node:test`. No new dependency.

**Spec:** `docs/superpowers/specs/2026-12-26-pwa-offline-design.md`

## Global constraints

- Production only. Without HTTPS or a service worker, the app works as before.
- Never reload by itself. Offline is read-only.
- No fixed color in a component. Text in simple English.

## Review focus

1. An error page or a login page must never replace the saved page.
2. A failed or partial download must keep the old copy.
3. After a deployment, an old page must still find its files until it reloads.
4. A cached page from yesterday must use the date of today.
5. "Remove offline data" must stay in effect after a reload.

## Task 1: Version and details on the server

- `src/server/offline.ts`: `dataVersion(): Promise<{ version, build, revision }>`, `buildFiles(): Promise<string[]>`, `savedDetails(revision)` → `{ uuid, game, ignored, extras }[]`.
- `src/app/api/offline/route.ts`: `{ version, build, revision, stamp, files }`.
- `src/app/api/offline/details/route.ts?revision=N`: `{ plays }`, 409 if stale.
- `page.tsx` reads the version before the library and passes it to `Dashboard`, which writes `data-version` on the shell. A page with a missing part gets no version.

## Task 2: Service worker

- `public/sw.js`; messages `{ type: "sync", version }` → `{ state: "current" | "changed" | "offline", version, build, revision }` and `{ type: "clear" }`.
- `/` comes from the copy first. `/?fresh` comes from the network first. Build files, pictures and covers come from the cache first. Play details and score sheets come from the downloaded details of the same revision.
- `tests/offline.test.mjs` runs the file with a fake cache and covers review focus 1 to 3.
- Dockerfile and `.dockerignore` include `public/`.

## Task 3: App

- `src/app/offline.ts`: `useOffline()`, `ownChange()`, `refresh()`, `removeOffline()`, `keepOffline()`.
- `src/app/offline-bar.tsx`: the offline message and "New data available".
- Disable edits and import when offline. Set the clock when the page starts. Settings has the button to remove or keep the data.

## Task 4: Install

- `src/app/manifest.ts`, `public/icons/`, Apple metadata, and a `theme-color` that follows the theme.

## Task 5: Docs and checks

- `docs/DEPLOYMENT.md`, `docs/DESIGN_SYSTEM.md`, README. Tests, `tsc`, build, and a disposable Docker stack.
