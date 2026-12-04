# Module boundaries

Business capabilities live in `apps/web/src/modules/<name>/`. Today these are `auth`, `organizations`
and `workspaces`. Future modules (brands, campaigns, research, tasks, assets, reviews, analytics) follow
the same shape.

```
modules/<name>/
  domain/           Pure rules and types. No framework, no database, no I/O.
  application/      Use cases (services), ports (interfaces), Zod input schemas.
  infrastructure/   Adapters implementing ports: Prisma repositories, external SDKs.
  ui/               React components specific to this module.
  index.ts          Public server API of the module.
  client.ts         Public browser-safe API (client components, client SDKs).
```

## Dependency direction

```
ui ─▶ application ─▶ domain
        ▲
infrastructure ──┘   (implements application ports)
```

- **domain** imports nothing from the app, frameworks, Prisma or Redis. ESLint enforces this.
- **application** depends on domain and on _ports_ (interfaces). Services are created by factory
  functions that receive their dependencies, so they can be unit-tested with in-memory fakes. See
  `organization-service.test.ts`.
- **infrastructure** depends on application ports and `@adnova/database`.
- The **composition root** `src/lib/server/services.ts` wires real adapters into services. Nothing else
  constructs infrastructure.

## Cross-module rules

- Code outside a module may import **only** `@/modules/<name>` (resolves to `index.ts`) or
  `@/modules/<name>/client`. Deep imports such as `@/modules/organizations/infrastructure/...` fail lint
  (`no-restricted-imports`).
- Modules talk to each other through their public services. For example, the workspaces service depends
  on `OrganizationService.requireAccess` and does not query memberships itself.
- Import cycles fail lint (`import-x/no-cycle`).
- `packages/permissions` and `packages/shared` are pure. They may not import Next.js, React, Prisma,
  BullMQ or ioredis.

## Shared packages vs. modules

Put code in a **package** when both apps need it (web and worker) or when it is infrastructure-agnostic
(errors, permissions, validation). Put it in a **module** when it is a business capability. When a
second deployable needs a module's logic, extract its domain and application layers into a package.
Do not duplicate the logic.

## When to split a service out

Not yet. Splitting is warranted only when a module needs independent scaling that the worker cannot
provide, or a different runtime, or team ownership requires independent deploys. The module boundaries
above keep that extraction mechanical. See [ADR 0001](../decisions/0001-modular-monolith.md).
