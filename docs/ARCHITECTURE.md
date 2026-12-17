# Application architecture

[Product requirements](PRODUCT_REQUIREMENTS.md) · [Data model](DATABASE_DESIGN.md) · [Deployment](DEPLOYMENT.md)

## Confirmed runtime

One Next.js application and one PostgreSQL service on Docker Standalone. Portainer builds the application locally from Git. A single published application port serves the UI and same-origin API. PostgreSQL is reachable over the stack network only.

```text
Desktop browser
  └── Next.js App Router
        ├── React pages and interactive widgets
        ├── Route Handlers and server-side queries
        ├── Import, analytics, reporting and discovery services
        ├── Prisma ── PostgreSQL on persistent storage
        └── BGG adapter ── permitted remote metadata and images
```

| Layer | Responsibility |
| --- | --- |
| TypeScript, React, Next.js | Server-render initial pages. Use client components for charts, filtering, drag and drop and table controls. |
| Tailwind CSS, shadcn/ui, Lucide | Shared theme and accessible interaction patterns. |
| Apache ECharts, TanStack Table, React Grid Layout | Visualizations, configurable tables and editable dashboard grids. |
| Route Handlers and Zod | Validate files, query parameters, preferences and mutations at the server boundary. |
| Prisma and PostgreSQL | Migrations, transactions, indexed reads, exact numeric amounts and aggregation. Use parameterized SQL for queries Prisma cannot express cleanly. |

Use the Node.js runtime for database and file processing. Pin compatible dependency versions and commit the lockfile during implementation. Keep database access, BGG credentials and file handling server-only.

## Proposed module boundaries

- `src/app` owns routes, layouts, loading states and HTTP adapters. Server components call the same query services as API endpoints.
- `src/features` owns library, dashboard, player, calendar and reporting UI. Widgets receive a filter context and a typed data result.
- `src/domain` owns scoring, eligibility, period math, session grouping and achievement rules. Pure functions accept normalized records and explicit settings.
- `src/server` owns import adapters, repositories, jobs, BGG access, export generation and cache invalidation.
- `prisma` owns schema and migrations. Tests use synthetic exports, fixed clocks and fake BGG responses.

## Proposed request contracts

| Method and path | Behavior |
| --- | --- |
| `POST /api/import/preview` | Parse one bounded JSON upload. Return a short-lived preview token, digest, active revision, counts and diagnostics. |
| `POST /api/import/confirm` | Accept token and the same file, check digest and revision, revalidate, commit once and return the new revision. |
| `GET /api/status` | Current import summary, calculation status, integration availability and last refresh. |
| `GET /api/plays` | Typed filters, stable ordering, page cursor and matching totals. |
| `GET /api/metrics/[key]` | Metric, unit, numerator/denominator where applicable, coverage, exclusions, revision and matching detail filter. |
| `PUT /api/layouts/[id]` | Validate widget definitions, positions and expected layout version before saving. |
| `POST /api/bgg/refresh` | Queue eligible IDs and return a job reference. |
| `GET /api/health/live` and `GET /api/health/ready` | Process liveness and database/schema readiness. Return minimal status without personal information. |

Keep the selected file in browser memory until confirmation. Store only token metadata on the server and expire abandoned previews. Use 413 for oversized input, 422 for invalid records, 409 for stale or reused confirmations and 503 for unavailable storage. Return field paths and short diagnostic codes without exposing raw input.

## Consistency and recovery

1. Serialize confirmation with a PostgreSQL transaction lock. Compare the expected revision inside the lock. Follow the [replacement protocol](IMPORT_FORMAT.md).
2. Commit the new revision, imported records, aggregate import summary and pending calculation jobs together. A failed transaction leaves the previous revision intact.
3. Read summary and detail rows from a consistent database snapshot. Include revision in cursors, derived results and private cache keys. Reset pagination on revision mismatch.
4. Use direct queries for core counts. Show a pending state for heavier analysis until its matching revision is ready. Never serve a previous revision's rankings against new plays.
5. Run durable jobs from the same application container using a supervised worker or a tested long-lived Node process. Claim jobs with a lease, recover expired claims on restart and retry bounded transient failures. No reliance on a request continuing after its response.
6. Before publishing results, lock and verify the active revision again. Discard superseded work. Enrichment failures leave the library intact. Offer manual retries for failed jobs.

Proposed job uniqueness is revision, job kind, subject and rules version. A settings change that alters results invalidates affected calculations. Cache BGG data separately by external ID. Include enrichment freshness in dependent caches.

## Security and operations

No authentication is a deliberate trust decision. Enforce private network access at the host. Require same-origin requests and anti-CSRF checks for mutations, reject unexpected hosts and avoid permissive CORS. These measures cannot protect against someone with direct trusted-network access.

Set private responses to `no-store` by default. Validate all filters and limit pagination, exports, upload bytes and nested JSON complexity. Render imported text as text. Neutralize spreadsheet formulas, escape SVG contents and restrict report renderers from fetching arbitrary URLs. Apply the [BGG network rules](BGG_INTEGRATION.md).

Log request IDs, timings, counts, error codes, job state and revision only. Keep raw values, files, personal names, credentials and signed URLs out of logs. Test import failure injection, worker restart, overlapping confirmations, cache invalidation and loss of external connectivity.
