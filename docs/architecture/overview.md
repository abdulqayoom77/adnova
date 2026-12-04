# Architecture overview

ADNOVA is a **modular monolith**: one deployable web application and one background worker, both built
from a single TypeScript monorepo. Modules are separated by enforced code boundaries, not by the network
([ADR 0001](../decisions/0001-modular-monolith.md)).

```
                    ┌──────────────────────────── apps/web (Next.js) ───────────────────────────┐
 Browser ──HTTPS──▶ │ proxy.ts ─▶ pages (RSC) / server actions / route handlers (/api/v1, /api/auth)│
                    │                     │                                                       │
                    │          modules/<name>/application  (use cases, requireAccess)            │
                    │                     │                                                       │
                    │          modules/<name>/infrastructure (Prisma repositories, Better Auth)   │
                    └─────────────────────┼─────────────────────────────┬───────────────────────────┘
                                          ▼                             ▼ enqueue (future producers)
                                   PostgreSQL  ◀──────────────────  Redis (BullMQ)
                                          ▲                             │
                    ┌─────────────────────┼──── apps/worker ───────────▼──────────────────────────┐
                    │ processors (typed job routing) ─▶ jobs ─▶ Prisma          /health/live|ready │
                    └──────────────────────────────────────────────────────────────────────────────┘
```

## Deployables

| App           | Runtime                   | Responsibility                                                          |
| ------------- | ------------------------- | ----------------------------------------------------------------------- |
| `apps/web`    | Next.js (Node.js runtime) | UI, authentication, REST API (`/api/v1`), synchronous use cases         |
| `apps/worker` | Node.js, bundled by tsup  | Scheduled and background jobs (BullMQ); `/health/live`, `/health/ready` |

The worker is a separate process so that slow or retried work (AI calls, imports, media processing)
never blocks web requests, and so that each can be scaled independently. Both share the same packages
and database ([ADR 0006](../decisions/0006-background-jobs-bullmq.md)).

## Packages

Internal packages ship TypeScript source; consumers compile it. Next.js uses `transpilePackages` and
the worker's tsup bundles `@adnova/*`. That means no build step per package and no stale `dist` folders.

| Package               | Depends on           | Purpose                                                  |
| --------------------- | -------------------- | -------------------------------------------------------- |
| `@adnova/shared`      | none                 | `AppError` hierarchy and error codes, `Actor`            |
| `@adnova/permissions` | none                 | Permission catalogue and role policy (pure functions)    |
| `@adnova/validation`  | zod                  | Shared schemas: ids, slugs, display names, pagination    |
| `@adnova/config`      | zod                  | Env schemas and loaders per runtime; secret-leak guard   |
| `@adnova/logger`      | pino                 | Structured logger with redaction                         |
| `@adnova/database`    | prisma, pg           | Schema, migrations, client factory, health, test helpers |
| `@adnova/queue`       | bullmq, ioredis, zod | Job contracts and queue/connection helpers               |
| `@adnova/storage`     | none                 | Object-storage port and tenant-scoped object keys        |

## Request lifecycle (API)

1. **`proxy.ts`** assigns an `x-request-id`. For `/app/**` pages without a session cookie it redirects
   to sign-in. This is only an optimisation; it is never the security check.
2. **`apiRoute()`** wraps every handler. It adds correlation-id logging, maps typed errors to the
   envelope, and turns unknown errors into a generic 500 that goes to `reportError`.
3. **Handler:** `requireActor()` verifies the session against the database, then input is parsed with
   Zod (`parseJsonBody`, `parseSearchParams`).
4. **Use case** (module application service) calls `requireAccess(actor, organizationId, permission)`.
   Non-members get **404**, members without the permission get **403**.
5. **Repository** queries Prisma, always filtered by `organizationId`.
6. **Response envelope:**

```jsonc
// success: meta carries pagination when the endpoint is paginated, otherwise {}
{ "success": true, "data": { … }, "meta": { "page": 1, "limit": 20, "total": 3, "totalPages": 1 } }
// failure: details only for validation errors; requestId is also sent as the x-request-id header
{ "success": false, "error": { "code": "NOT_FOUND", "message": "Organization not found", "requestId": "…" } }
```

## Pages

Authenticated pages under `/app` are server components. The layout calls `requireUserForPage()`, which
reads request headers first so that these routes are always dynamically rendered and never prerendered
with secrets at build time. Today, client forms submit to the `/api/v1` route handlers. If server actions are
added, they must call the same module services, so authorization lives in one place.

## Configuration

Every runtime validates its environment with Zod at startup and fails fast, printing variable **names**
only, never values. See [environment.md](../development/environment.md).

## Observability

- **Logs:** pino JSON to stdout with `service`, `env` and (for requests) `requestId` fields, and redaction of
  secret-looking keys.
- **Errors:** `reportError()` is the single boundary. Wiring it to Sentry is a contained change once
  `SENTRY_DSN` is provisioned.
- **Audit:** `recordAuditEvent()` emits structured `audit: true` log events for security-relevant actions,
  such as organization creation. A persistent audit log table is planned.
- **Health:** web `GET /api/health/live` (process up), `GET /api/health` (database reachable; 503 if not).
  Worker `:3001/health/live` and `/health/ready` (database and Redis).

## Further reading

- [Module boundaries and dependency direction](module-rules.md)
- [Database conventions](database-rules.md)
- [Security model](../security/overview.md)
