# Portainer deployment plan

[Architecture](ARCHITECTURE.md) · [BGG access](BGG_INTEGRATION.md) · [Roadmap](ROADMAP.md)

**Persistent import release.** Follow the [quick start](../README.md) for the current stack. Upgrading adds database tables through the startup migration. Keep the stack name, PostgreSQL volume and password unchanged. Never share a database dump or a real export in a bug report.

## Confirmed target

| Setting | Value |
| --- | --- |
| Environment | Docker Standalone managed by Portainer |
| Stack method | Git repository |
| Repository | `https://github.com/IvanoAlvino/game-night-atlas` |
| Reference | `refs/heads/main` once the deployment files are present |
| Compose path | `docker-compose.yml` at repository root |
| Application | Build locally with `build: .` using the root Dockerfile |
| Database | PostgreSQL, private stack network, persistent named volume |
| Access | Trusted private network only, no application login |

The owner pushes source updates to GitHub. Portainer pulls and builds on the home server. No custom registry, GitHub Actions or image push is required. Builds may need outbound access to GitHub, base images, PostgreSQL images the npm registry and binaries.prisma.sh. Runtime enrichment is optional.

## Repository deliverables

- Multi-stage Dockerfile with pinned compatible Node base, locked installation, Prisma client generation, Next.js production build and non-root runtime. Include migration tooling and committed migration files. Build without a live database or private backup.
- Root Compose file with services `app` and `db`, restart policies, readiness checks, local build context, one published application port, no published database port, and durable named storage. Pin PostgreSQL major version and match the volume mount to its documented data directory.
- `.dockerignore` and `.gitignore` excluding secrets, backups, logs, build outputs, dumps and local storage. Include only safe placeholders in `.env.example`. Never copy a real export into the image.
- Startup sequence waits for database readiness, runs `prisma migrate deploy` and serves requests only after success. No destructive schema reset or automatic seed over imported data. Fail visibly on migration errors.
- Persistent storage for PostgreSQL and any permitted local media cache. Never depend on the directory Portainer recreates during Git updates. Use the same stack name and stable volume identities across redeployments.

## Portainer variables

Only `POSTGRES_PASSWORD` is required. The browser origin for writes is checked against the request scheme, host and port. If using a reverse proxy, preserve the original Host including any public port and set the forwarded protocol at the proxy.

| Name | Purpose |
| --- | --- |
| `APP_PORT` | Optional host port, default 3000. The internal listener stays on 3000. |
| `POSTGRES_DB`, `POSTGRES_USER` | Dedicated database and role for this stack. |
| `POSTGRES_PASSWORD` | Strong unique secret supplied at deployment. Keep out of Git, build arguments and logs. |
| `DATABASE_URL` | Constructed inside the app container from the PostgreSQL variables. Do not set it separately in Portainer. |
| `TZ` | Proposed operational timezone Europe/Rome. The application stores its own display timezone. |
| `BGG_ENABLED` | Set to `true` to permit live BGG lookups. Also needs `BGG_API_TOKEN`. Default: off. See [BGG access](BGG_INTEGRATION.md). |
| `BGG_API_TOKEN` | Bearer token of your registered BGG application. Server-side only. The app container needs outbound HTTPS to `boardgamegeek.com`. |

Use Portainer's protected configuration facilities where available. Treat anyone with container inspection or stack management rights as privileged. Limit the application database role to its own database. Changing PostgreSQL initialization variables on an existing volume does not rotate existing credentials.

## First deployment

1. Verify the selected Portainer version supports building a Compose service from a checked-out Git context on the selected Standalone endpoint. Check host CPU architecture, free storage, memory and port availability.
2. Ensure the intended branch contains the root deployment files. In Portainer choose **Stacks → Add stack → Repository**. Set stack name `bg-stats` (keep this name on an existing stack, because the database volume depends on it), repository, reference and Compose path as above. For private repositories configure read-only Git access through Portainer.
3. Set variables and review published ports, volume names and build context. Docker publishes the app on all host interfaces. Restrict the published port to trusted clients using Docker-aware firewall rules. Verify isolation from guest networks, WAN and unintended IPv6 routes.
4. Deploy. Confirm a local build occurred, the database is healthy, migrations completed and the app reached readiness. Verify `/api/health/live` and `/api/health/ready` without exposing credentials. BGG availability is independent of readiness.
5. On a new stack import a synthetic backup, change the theme and check totals. On an existing personal stack, check saved totals without replacing the library. Restart the stack and confirm persistence. Check an untrusted client cannot connect and the database has no published host port.
6. Only after these checks import the personal backup. Anyone with access can see private records and replace them. Do not expose the app through a public tunnel or router port forward.

## Git updates and recovery

**Routine update.** Back up the database, review migrations and record the working commit. Pull and redeploy from Portainer. Verify a rebuild using build logs and a visible release identifier. A Git pull alone does not prove a new local image was built. Test with two distinct commits. If the installed version reuses stale images, establish the supported rebuild procedure for that version before enabling automated updates.

**Backup.** Keep Android exports outside the repository. Take consistent PostgreSQL logical backups with a compatible `pg_dump` in custom format using a protected operator workflow. Back up non-reconstructible media separately. Encrypt and retain copies outside the stack, including the web-only settings and custom goals in the database. Keep credentials separate. Copying a live database directory is unsafe.

**Restore rehearsal.** Create an isolated empty database with compatible PostgreSQL and restricted networking. Restore with `pg_restore`, start the matching application revision, verify migrations, imported counts, settings, goals and layout, then test a new import. Do not overwrite the working database during rehearsal.

**Failed release.** Stop new writes, preserve logs and volumes, and inspect build and migration status. Rebuild the previous commit only if its schema is compatible. Otherwise restore the pre-update backup to a separate database, validate with the matching release and switch the stack after verification. Never remove the production volume to fix startup. An Android reimport alone cannot recover web preferences.

**Diagnostics.** For failed builds check context, lockfile and resource limits. For database failures check service DNS, volume identity, credentials and migration history. For missing artwork or ranks inspect integration status without resetting the library. Redact personal values and credentials before sharing logs.
