# Deployment

The app is one Docker Compose stack: `app` (Next.js) and `db` (PostgreSQL 17). Docker builds the app from this repository. The database has no published port.

> [!WARNING]
> There is no login. Anyone who can reach the port can read and replace the library. Docker publishes the port on all interfaces, so restrict it with a firewall that works with Docker. Do not forward it from your router.

## Portainer

1. Go to **Stacks → Add stack → Repository**.
2. Set the repository `https://github.com/IvanoAlvino/game-night-atlas`, the reference `refs/heads/main` and the compose path `docker-compose.yml`.
3. Set `POSTGRES_PASSWORD` and deploy.
4. Open `http://<server>:3000`.

**Do not rename the stack later.** The database volume gets its name from the stack. A new name gives a new, empty database.

## Variables

| Name | Use |
| --- | --- |
| `POSTGRES_PASSWORD` | Required. If you change it later, the existing database keeps the old password. |
| `APP_PORT` | Port on the host. Default: 3000. |
| `TZ` | Time zone of the container. The app has its own time zone setting. |
| `BGG_ENABLED`, `BGG_API_TOKEN` | Live BoardGameGeek data. See [BGG integration](BGG_INTEGRATION.md). |

## Update

Back up the database, then use **Pull and redeploy** in Portainer, or `git pull && docker compose up --build -d --wait`. Database migrations run at startup. If the app does not start, read the logs. Never delete the volume to fix a problem.

## Back up and restore

You can import your plays again from BG Stats. Only the database has the player pictures, dashboards, saved filters, BGG matches, session corrections and BGG rank history.

```sh
# Back up. For a different stack name, change bg-stats.
docker exec bg-stats-db-1 pg_dump -U bgstats -Fc bgstats > bgstats.dump

# Restore. This replaces the current data.
docker stop bg-stats-app-1
docker exec -i bg-stats-db-1 pg_restore -U bgstats -d bgstats --clean --if-exists < bgstats.dump
docker start bg-stats-app-1
```

The backup contains private data. Keep it out of the repository.

## HTTPS

Use a reverse proxy. It must keep the original `Host` header, with the port, and set `X-Forwarded-Proto`. Without them, the app refuses to save changes.

## Install and offline use

Over HTTPS, you can install the app from the browser menu (on an iPhone: **Share → Add to Home Screen**). Without HTTPS, the browser permits no offline copy.

- With a login proxy, such as Cloudflare Access, the browser must send its cookie to get the manifest. Thus the link in `src/app/layout.tsx` has `use-credentials`. Do not use `app/manifest.ts`: Next.js then writes the link without it.
- Each device keeps a copy of the library, notes and score sheets. **Settings → Offline data** removes it. The copy has no password, so use this on a shared device.
- The app opens from the copy. Then it asks `/api/offline` for the version, and downloads only if the version changed. The version covers imports, settings, dashboards, pictures and the app build.
- Something new on the page that you can change without an import must be part of `dataVersion()` in `src/server/offline.ts`. If not, other devices keep the old data.
- After a save, call `ownChange()` from `src/app/offline.ts`.
- `/?fresh` opens the app from the server and not from the copy.

## Health checks

`/api/health/live` checks the web process. `/api/health/ready` also checks the database.
