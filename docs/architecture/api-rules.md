# API rules

Applies to `/api/v1` route handlers and, if added, server actions. Authentication endpoints under `/api/auth/*` belong
to Better Auth. Use the `create-api-endpoint` skill for new endpoints. Reference handlers:
`apps/web/src/app/api/v1/organizations/route.ts` and
`apps/web/src/app/api/v1/organizations/[organizationId]/workspaces/route.ts`.

## Shape of a handler

```
apiRoute(handler)           request id · structured log · AppError → envelope · unknown → generic 500
  └─ requireActor()         authentication against the database (401)
  └─ parse input (Zod)      body / query / params (400 VALIDATION_ERROR with field details)
  └─ service.method()       requireAccess(actor, organizationId, permission) → 404 / 403, then the use case
  └─ ok() / created()       standard envelope
```

Handlers stay **thin**: no business rules, no Prisma, no permission logic. Those belong in the module's service and
repository.

## Rules

1. **Validation at the boundary:**
   - bodies use `parseJsonBody(request, schema)`, which also requires `Content-Type: application/json` and limits
     size to 1 MB;
   - query strings use `parseSearchParams(request.url, schema)`;
   - other values use `parseWithSchema`;
   - schemas live in the module's `application/schemas.ts`.
2. **Authentication:** every protected handler calls `requireActor()` first.
3. **Authorization:**
   - the service calls `organizations.requireAccess(actor, organizationId, permission)` before any data access;
   - non-members and malformed or foreign ids get `404 NOT_FOUND`; members without the permission get
     `403 FORBIDDEN`;
   - child resource ids are validated with `idSchema` and looked up **within** the organization.
4. **Envelope:**
   - success is `{ success: true, data, meta }` via `ok(data, { meta })`, `created(data)` (201) or
     `noContent()` (204);
   - failure is `{ success: false, error: { code, message, details?, requestId? } }`, produced only by throwing
     `AppError`s;
   - every response carries `x-request-id`.
5. **Safe errors:**
   - never return stack traces, SQL, provider messages or secrets;
   - unknown errors return a generic message, and details go to logs and `reportError`.
6. **Pagination:** collection endpoints accept `page` and `limit` (`paginationQuerySchema`, limit capped) and return
   `meta: { page, limit, total, totalPages }`. No unbounded lists.
7. **Rate limiting:**
   - expensive operations (AI generation and analysis, imports and exports, invitations, anything that sends
     email) check a `RateLimiter` keyed by actor and organization, and throw `RATE_LIMITED` (429);
   - auth endpoints are rate-limited by Better Auth.
8. **Idempotency:**
   - payment, webhook and other at-least-once operations verify the provider signature first;
   - record the provider event id under a unique constraint;
   - treat a duplicate as success without re-processing.
   - Client-initiated payment calls accept an `Idempotency-Key`.
9. **Long-running work:**
   - enqueue a job with a contract from `@adnova/queue` and respond `202 Accepted` with a reference;
   - never hold a request open for slow third-party calls.
10. **Audit:** security-relevant mutations call `recordAuditEvent` after success, for example creating an organization
    or changing roles, membership, billing or integrations.
11. **HTTP semantics:**
    - methods: `GET` (safe), `POST` (create, actions), `PATCH` (partial update), `DELETE`;
    - resources are plural nouns nested under their owner;
    - status codes match the envelope.
12. **Versioning:** breaking changes require a new version path; additive changes do not.

## Known gaps

The existing list endpoints `GET /api/v1/organizations` and `GET /api/v1/organizations/:id/workspaces` predate rule 6
and return full lists. Both are naturally small (a user's organizations, an organization's workspaces). Add pagination
before either can grow large. Any new collection endpoint must paginate from the start.

## Tests

Every endpoint has:

- service unit tests, including the permission checks;
- tenant-isolation integration cases (`NOT_FOUND` for non-members and foreign ids, `FORBIDDEN` for
  under-privileged members, no cross-tenant rows);
- a Playwright smoke check that it returns the 401 envelope without a session, where relevant.
