---
name: create-api-endpoint
description: Add an ADNOVA /api/v1 route handler with Zod validation, session authentication, permission-based authorization through the module service, tenant isolation, the standard response envelope, pagination, rate limiting and tests. Use for any new or changed HTTP endpoint.
---

# Create an API endpoint

## When to use

For any new or changed route handler under `apps/web/src/app/api/v1/`. Auth endpoints are owned by Better Auth
(`/api/auth/*`); do not add handlers there.

## Required inputs

1. **Method and path:** resources are plural nouns, nested under their owner:
   `/api/v1/organizations/[organizationId]/workspaces`.
2. **Module service method** it calls; create it first if it doesn't exist.
3. **Permission** required (`packages/permissions/src/catalogue.ts`).
4. **Input:** body, query and params, each with a Zod schema.
5. **Output shape** and status codes.
6. Is it **expensive** (needs rate limiting)? Is it a **webhook or payment** (needs idempotency)? Is it
   **long-running** (should enqueue a job)?

## Read first

- `docs/architecture/api-rules.md`, `docs/security/overview.md`
- Reference handlers: `apps/web/src/app/api/v1/organizations/route.ts` and
  `apps/web/src/app/api/v1/organizations/[organizationId]/workspaces/route.ts`
- Helpers: `apps/web/src/lib/api/{route,response,validation}.ts`

## Workflow

1. **Service first.**
   - The module's application service method takes `(actor, organizationId, input)`.
   - It calls `requireAccess(actor, organizationId, "<permission>")` before any data access.
   - The repository scopes by `organizationId`.
2. **Schemas:** put the input schemas in `modules/<name>/application/schemas.ts`, exported via `index.ts`.
   - Route ids are untrusted.
   - The organization id is validated by `requireAccess` (malformed or foreign ids become `NOT_FOUND`).
   - Child resource ids are validated with `idSchema` in the service before querying (see `getWorkspace`).
3. **Handler:** `app/api/v1/.../route.ts`:

   ```ts
   export const GET = apiRoute<RouteContext<"/api/v1/organizations/[organizationId]/things">>(
     async ({ request, context }) => {
       const actor = await requireActor();
       // Untrusted: requireAccess (inside the service) rejects malformed or foreign ids as NOT_FOUND.
       const { organizationId } = await context.params;
       const query = parseSearchParams(request.url, paginationQuerySchema);
       const { items, total } = await getThingService().list(actor, organizationId, query);
       return ok(items, { meta: buildPageMeta(query, total) });
     },
   );
   ```

   - mutations: `parseJsonBody(request, schema)` → service → `created(data)` / `ok(data)` / `noContent()`;
   - security-relevant mutations: `recordAuditEvent({...})` after success.

4. **Pagination:** every collection uses `paginationQuerySchema`, `toSkipTake` in the repository, and returns
   `meta` from `buildPageMeta`. No unbounded lists.
5. **Rate limiting:**
   - for expensive operations, check a `RateLimiter` keyed by actor and organization;
   - throw or return `RATE_LIMITED` (429) with `Retry-After`.
6. **Idempotency (webhooks and payments):**
   - verify the signature before parsing;
   - persist the provider event id with a unique constraint;
   - treat a duplicate as success, without re-processing.
7. **Long work:** enqueue a job (`enqueueJob` with a contract from `@adnova/queue`) and return `202` with the job
   reference.

## Implementation requirements

- No business logic in the handler: authorization, rules and data access live in the service and repository.
- Never build error JSON by hand. Throw `AppError` subclasses; unknown errors become a generic 500.
- Never echo raw input or internal error messages.
- Non-members get `404`; under-privileged members get `403`. That comes for free from `requireAccess`.
- Typed route context (`RouteContext<"/api/v1/...">`).

## Tests (required)

- Service unit tests covering the permission check and rules.
- Tenant-isolation integration cases:
  - another organization's id gives `NOT_FOUND`;
  - an under-privileged member gives `FORBIDDEN`;
  - no cross-tenant rows are returned.
- `apps/web/src/lib/api/api.test.ts`-style tests for any new helper.
- An e2e smoke test that the endpoint returns `401` in the error envelope without a session.

## Validation

```bash
pnpm check
pnpm test:integration
pnpm build && CI=true pnpm test:e2e
```

## Definition of done

- [ ] Authenticated, validated, authorized through the service, and tenant-scoped.
- [ ] Standard envelope; correct status codes; paginated if a collection.
- [ ] Rate limiting, idempotency and job offloading applied where relevant.
- [ ] Unit, tenant-isolation and smoke tests pass.
- [ ] The PR's "Security impact" section is filled in.
