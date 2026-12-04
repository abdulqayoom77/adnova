# ADNOVA: instructions for Claude

ADNOVA is the **Creative Operations & Intelligence Platform**: one multi-tenant workspace where creative teams run brands,
campaigns, research, AI-assisted creative analysis, tasks, asset reviews and performance analytics. Customers are
**organizations** (tenants). Each organization holds **workspaces**, and users join organizations through **memberships** with roles.
It is built by a solo founder with AI assistance and launches publicly, so correctness, security and maintainability
matter more than speed.

The foundation is in place: auth, organizations, workspaces, CI and security automation. Product modules are built on
top of it. **Do not rewrite or restructure what exists.** Extend it in the established patterns.

## Before you implement anything

1. Read the docs for the area you are changing:
   - [docs/architecture/overview.md](docs/architecture/overview.md) and [module-rules.md](docs/architecture/module-rules.md), always.
   - [coding-standards.md](docs/architecture/coding-standards.md), always.
   - [component-standards.md](docs/architecture/component-standards.md) for UI.
   - [api-rules.md](docs/architecture/api-rules.md) for route handlers and server actions.
   - [database-rules.md](docs/architecture/database-rules.md) for schema or queries.
   - [testing-rules.md](docs/architecture/testing-rules.md) for any change.
   - [docs/security/overview.md](docs/security/overview.md) for anything touching auth, access or data.
2. Read the existing module closest to what you are building (`apps/web/src/modules/organizations` is the reference
   module) and copy its shape.
3. Use the project skills when they fit: `create-module`, `create-component`, `create-api-endpoint`,
   `prisma-migration`, `code-review` (in `.claude/skills/`).
4. If the task needs an architectural change, stop. Explain the trade-off, and record the decision as an ADR in
   `docs/decisions/` before or with the change.

## Stack

| Area       | Technology (version)                                                          |
| ---------- | ----------------------------------------------------------------------------- |
| Runtime    | Node.js 26 (`.nvmrc`), pnpm 12.26 (`packageManager`), Turborepo 2.11          |
| Language   | TypeScript ~6.0, strict (`tsconfig.base.json`)                                |
| Web        | Next.js 16.5 App Router + Turbopack, React 19.3, `proxy.ts` (not middleware)  |
| UI         | Tailwind CSS 4.3, shadcn/ui (new-york, Radix 1.8), lucide-react, next-themes  |
| Data       | PostgreSQL, Prisma 7.10 (`prisma-client` generator, `pg` adapter), UUIDv7 ids |
| Auth       | Better Auth 1.7 (email + password, database sessions)                         |
| Validation | Zod 4.6                                                                       |
| Jobs       | BullMQ 6.7 + ioredis 6.1 in `apps/worker`                                     |
| Logging    | pino 10 via `@adnova/logger`                                                  |
| Tests      | Vitest 5, Testing Library 16, Playwright 1.65                                 |
| Quality    | ESLint 9 (type-aware), Prettier 3, Husky, lint-staged, commitlint             |

## Repository map

```
apps/web/src/
  app/              Routes only: pages, layouts, route handlers. Thin composition.
  components/ui/    Design-system primitives (shadcn/ui). Never business logic.
  components/*      Shared app components: layout, feedback, brand.
  modules/<name>/   Business capabilities: domain/ application/ infrastructure/ ui/ + index.ts + client.ts
  lib/api/          API conventions: apiRoute(), ok()/fail(), parseJsonBody()
  lib/server/       Server-only infrastructure: env, db, logger, services (composition root), audit
apps/worker/src/    BullMQ worker: queues/, processors/, jobs/, infrastructure/
packages/           config, database, logger, permissions, queue, shared, storage, validation
tooling/architecture  The architecture checker (`pnpm check:architecture`)
docs/               architecture, development, security, ci-cd, decisions (ADRs)
```

## Architecture, the non-negotiables

The architecture is a **modular monolith** ([ADR 0001](docs/decisions/0001-modular-monolith.md)).

- **Dependency direction inside a module:** `ui → application → domain`. `infrastructure` implements `application` ports.
  - Domain code imports only pure packages (`zod`, `@adnova/permissions`, `@adnova/shared`, `@adnova/validation`).
  - Application code never imports Prisma, Next.js, React, queues or loggers. It depends on ports.
  - Module UI may use browser-safe `*-client.ts` adapters, never other infrastructure.
- **Module boundaries:** other code imports a module only via `@/modules/<name>` (server) or
  `@/modules/<name>/client` (browser). No deep imports, relative or aliased.
- **Composition root:** only `apps/web/src/lib/server/services.ts` wires infrastructure into services.
- **Presentation never touches the database:** pages, components and module UI never import `@adnova/database`,
  Prisma or `@/lib/server/db`.
- **Client/server separation:** a `"use client"` file never imports `server-only` code, `@/lib/server/*`, a
  module's server entry, Node built-ins, or server packages. Files in `lib/server/` and `modules/*/infrastructure/`
  start with `import "server-only";`.
- **Configuration:** only the configuration boundaries read `process.env`: `lib/server/env.ts`,
  `lib/public-env.ts` and the worker entry. Everything else receives validated config.
- **Packages never import apps.** Apps never import each other.

All of the above is **enforced** by `pnpm check:architecture` and ESLint. Fix violations, never silence them.

## Coding conventions

- Strict TypeScript. Explicit types on exported functions of non-UI code. `unknown` plus narrowing at boundaries.
- Throw typed errors from `@adnova/shared` (`NotFoundError`, `ForbiddenError`, `ValidationError`, `ConflictError`, …).
  Never return error strings or `null` to signal failure where an error is meant.
- Validate every external input with Zod: bodies, params, query strings, job payloads, env.
- Server Components by default. `"use client"` only for interactivity.
- Imports are ordered by ESLint (`import-x/order`). Type-only imports use inline `type`.
- Names: files `kebab-case`, components `PascalCase`, functions `camelCase`, constants `SCREAMING_SNAKE_CASE`
  for true constants only.

Details: [coding-standards.md](docs/architecture/coding-standards.md).

## Database

Every tenant-owned row has `organization_id`, and **every** query filters by it, including lookups by id. Multi-step
writes use `$transaction`. Every schema change is a reviewed migration (`pnpm db:migrate --name …`). Never `db push`,
never edit an applied migration, never make a destructive change without an expand/migrate/contract plan.
Details: [database-rules.md](docs/architecture/database-rules.md).

## API

Route handlers are thin: `apiRoute()` → `requireActor()` → Zod parse → module service (which calls `requireAccess`)
→ `ok()/created()`. Errors are thrown as `AppError`s and become the `{ success:false, error:{ code, message } }`
envelope. Collections are paginated. Expensive operations are rate-limited. Payment and webhook handlers are
idempotent. Details: [api-rules.md](docs/architecture/api-rules.md).

## Security

- Authorization runs in the application service through `organizations.requireAccess(actor, organizationId, permission)`.
  Non-members get **404**, members without permission get **403**. Check permissions, never role names.
- `proxy.ts` is not a security boundary. Pages call `requireUserForPage()` and APIs call `requireActor()`.
- Secrets live in env only. `NEXT_PUBLIC_*` is public, so a secret-looking public name fails the build checks.
- Never log secrets, tokens, passwords or full request bodies.

## Testing

- `*.test.ts` unit, `*.int.test.ts` integration (real PostgreSQL), `*.spec.ts` Playwright.
- **Anything authorization- or tenant-sensitive needs an integration test** proving another tenant and an
  under-privileged member are denied (`apps/web/tests/integration/tenant-isolation.int.test.ts`).
- Bug fixes come with a test that fails without the fix.

## Commands

```bash
pnpm check                # format:check + lint + typecheck + check:architecture + db:validate + test:unit
pnpm check:architecture   # module boundaries, layering, client/server, env access, suppressions,
                          # component hierarchy, design tokens, destructive migrations
pnpm check:pr             # PR governance vs origin/main: branch name, risk, migrations, required tests
pnpm db:check-drift       # migrations match schema.prisma (needs a migrated DATABASE_URL)
pnpm test:integration     # needs TEST_DATABASE_URL (database name must contain "test")
pnpm build                # web + worker
pnpm test:e2e             # Playwright
pnpm db:migrate --name x  # new migration
```

Run `pnpm check` before declaring work done, plus `pnpm test:integration` when data access or authorization changed.
**Report only what you actually ran and what it printed.**

## CI

Every PR into `main` must pass:

- **CI passed:** format, lint (incl. jsx-a11y), typecheck, architecture, Prisma validate, unit tests, migration
  drift, integration and tenant-isolation tests, web and worker builds, Playwright e2e (incl. axe and 375px), and
  PR governance (title, branch name, declared risk, migration immutability, required tests).
- **Security:** CodeQL, Gitleaks, `pnpm audit`, and dependency review.

Branches are `<type>/<short-name>` (`feature/`, `fix/`, `hotfix/`, `refactor/`, `chore/`, `docs/`, `ci/`, `test/`,
`perf/`). Tick the PR's risk level honestly: CI fails if it is lower than the changed paths. Never merge just because
CI is green. See [docs/ci-cd/workflows.md](docs/ci-cd/workflows.md) and
[pull-request-governance.md](docs/ci-cd/pull-request-governance.md).

## Documentation

Update docs in the same change as the code:

- new env var: `.env.example`, `docs/development/environment.md`, and the Zod schema;
- new module: its own section in the component inventory or module docs, as applicable;
- architectural decision: an ADR.

Commits follow Conventional Commits (`feat(scope): …`).

## Never

- Bypass TypeScript errors (`@ts-ignore`, `as unknown as`, `!` without a proven invariant).
- Disable a lint rule to make checks pass. A justified, rule-specific `-- reason` suppression needs reviewer agreement.
- Add `any` without a documented justification in the code.
- Skip tests for authorization- or tenant-sensitive functionality.
- Import another module's internals, or add cross-module dependencies outside public entry points.
- Put business logic in UI components or route handlers.
- Expose server secrets (in `NEXT_PUBLIC_*`, client components, logs, error messages or fixtures).
- Change the architecture without recording why (ADR).
- Use `--no-verify`, weaken CI, or claim a check passed without running it.
