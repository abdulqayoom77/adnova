---
name: create-module
description: Scaffold a new ADNOVA business module (e.g. brands, campaigns, tasks) in apps/web/src/modules following the modular-monolith layers (domain, application, infrastructure, ui) with tenant-scoped repositories, permissions, wiring and tests. Use when adding a new business capability, not for small changes inside an existing module.
---

# Create a module

## When to use

When adding a new business capability that owns its own data and rules, such as `brands`, `campaigns`, `tasks`,
`assets` or `reviews`. **Do not** use it for a feature that belongs inside an existing module; extend that module.

## Required inputs

Ask for anything missing before starting:

1. **Module name:** plural, kebab-case (`brands`).
2. **Entities and fields**, and which ones belong to an organization and/or a workspace.
3. **Use cases:** e.g. list, get, create, update, archive. Each one needs **the permission it requires**
   (from `packages/permissions/src/catalogue.ts`, or a new one).
4. **Surfaces:** API endpoints, pages, background jobs.

## Read first

- `docs/architecture/module-rules.md`, `docs/architecture/coding-standards.md`
- `docs/architecture/database-rules.md`, `docs/architecture/api-rules.md`, `docs/architecture/testing-rules.md`
- Reference implementation: `apps/web/src/modules/organizations/` (ports, service factory, repository) and
  `apps/web/src/modules/workspaces/` (a module that depends on another module's public API).

## Workflow

1. **Schema** (use the `prisma-migration` skill):
   - add models with `organizationId` and an index; with a workspace, add `workspaceId` and the composite FK
     `(organizationId, workspaceId)` referencing `Workspace @@unique([organizationId, id])`;
   - create the migration.
2. **Permissions:** add any new keys to `catalogue.ts`, grant them per role in `roles.ts`, and extend
   `policy.test.ts`.
3. **Domain:** `modules/<name>/domain/<entity>.ts`. Types (`XSummary`), pure rules, constants. Imports only `zod`
   and `@adnova/{permissions,shared,validation}`.
4. **Application:**
   - `application/schemas.ts`: Zod input schemas (`createXInputSchema`) and their inferred types;
   - `application/ports.ts`: a repository interface. Every method takes `organizationId`;
   - `application/<name>-service.ts`: `createXService(deps)` returning an interface. Every method starts with
     `await deps.organizations.requireAccess(actor, organizationId, "<permission>")`.
5. **Infrastructure:** `infrastructure/prisma-<entity>-repository.ts`, starting with `import "server-only";`.
   - Implements the port; `organizationId` is in every `where`.
   - Maps `P2002` to `ConflictError`; returns domain types via `select`.
6. **Public API:**
   - `index.ts` exports types, the service factory, schemas and the repository class;
   - `client.ts` exports only browser-safe UI.
7. **Wiring:** add `getXService()` to `apps/web/src/lib/server/services.ts`.
8. **Surfaces:** endpoints via the `create-api-endpoint` skill; UI via the `create-component` skill; pages in
   `app/(app)/app/...` composing module UI with data from the service.
9. **Navigation:** enable the item in `components/layout/navigation.ts` once a page exists.
10. **Docs:** add the module to `docs/architecture/overview.md`; record an ADR if a new pattern was needed.

## Implementation requirements

- No Prisma, Next.js, React or logger imports in domain/application.
- No deep imports into other modules; use `@/modules/<other>`.
- No business rules in pages, route handlers or components.
- Typed errors only (`NotFoundError`, `ForbiddenError`, `ConflictError`, `ValidationError`).
- Explicit return types on exported functions.

## Tests (required)

- Domain rules: `domain/*.test.ts`.
- Service: `application/<name>-service.test.ts` with an in-memory fake repository. Cover the permission checks.
- Tenant isolation: add cases to `apps/web/tests/integration/tenant-isolation.int.test.ts`:
  - a non-member gets `NOT_FOUND`;
  - an under-privileged member gets `FORBIDDEN`;
  - lookups by id never cross organizations;
  - lists contain only the organization's data.

## Validation

```bash
pnpm check                 # format, lint, typecheck, architecture, prisma validate, unit tests
pnpm test:integration      # tenant isolation against PostgreSQL
pnpm build
```

## Definition of done

- [ ] Layers and public API match the reference module; `pnpm check:architecture` passes.
- [ ] Every use case enforces a permission through `requireAccess`.
- [ ] Unit, service and tenant-isolation tests added and passing.
- [ ] The migration is committed and reviewed; no destructive changes.
- [ ] Wired in `services.ts`; docs updated.
- [ ] Results reported exactly as the commands printed them.
