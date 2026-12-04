---
paths:
  - "apps/web/src/app/api/**"
  - "apps/web/src/lib/api/**"
  - "apps/web/src/modules/*/application/**"
---

# API rules

Standard: `docs/architecture/api-rules.md`. Reference handler: `apps/web/src/app/api/v1/organizations/route.ts`.

Every `/api/v1` handler:

1. Is wrapped in `apiRoute(...)`: request id, logging, and error-to-envelope mapping.
2. Authenticates with `requireActor()` (401 when there is no valid session).
3. Validates input with Zod via `parseJsonBody`, `parseSearchParams(request.url, schema)` or `parseWithSchema`.
   Route ids are untrusted:
   - `requireAccess` rejects malformed or foreign organization ids as `NOT_FOUND`;
   - services validate child ids with `idSchema` before querying.
4. Calls **one** module service method. The service calls
   `organizations.requireAccess(actor, organizationId, "<permission>")` and only then touches data.
5. Returns `ok(data, { meta })`, `created(data)` or `noContent()`. Errors are thrown `AppError`s. Never build
   error JSON by hand and never return stack traces or internal messages.

Also:

- Collections are paginated (`paginationQuerySchema`, `toSkipTake`, `buildPageMeta`) and return `meta`.
- Security-relevant mutations call `recordAuditEvent`.
- Expensive operations (AI calls, imports, exports, auth-adjacent actions) apply a `RateLimiter`.
- Webhook and payment handlers verify signatures and are idempotent (store and check the provider event id).
- Long work is enqueued as a job (`@adnova/queue` contract) and returns `202` with a reference.
- Versioning: breaking changes go to a new version path. Additive changes are fine.
- Every new endpoint gets tests: a service unit test, a tenant-isolation integration case, and a smoke test for the
  401 envelope where relevant.
