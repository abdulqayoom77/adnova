# Module rules

Business capabilities live in `apps/web/src/modules/<name>/`. Today these are `auth`, `organizations` and
`workspaces`. Future modules (brands, campaigns, research, tasks, assets, reviews, analytics) follow the same shape.
Use the `create-module` skill to add one.

```
modules/<name>/
  domain/           Pure rules and types. No framework, no database, no I/O.
  application/      Use cases (services), ports (interfaces), Zod input schemas.
  infrastructure/   Adapters implementing ports: Prisma repositories, external SDKs, framework glue.
  ui/               React components specific to this module.
  index.ts          Public server API of the module.
  client.ts         Public browser-safe API (client components, client SDK adapters).
```

## Dependency direction

```
ui ─▶ application ─▶ domain
        ▲
infrastructure ──┘   (implements application ports)
```

| Layer              | May import                                                                                                        | Must not import                                                                                        |
| ------------------ | ----------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| **domain**         | its own `domain/`, `zod`, `@adnova/{permissions,shared,validation}`                                               | anything else: frameworks, database, other app code                                                    |
| **application**    | own `domain/` and `application/`, other modules' `index.ts`, pure packages                                        | own `infrastructure/`/`ui/`, `@adnova/database`, Prisma, Next.js, React, queues, logger, `server-only` |
| **infrastructure** | own `domain/`, `application/`, `infrastructure/`, any server package                                              | own `ui/`                                                                                              |
| **ui**             | own `domain/`, `application/` (schemas/types), `ui/`, browser-safe `infrastructure/*-client.ts`, `@/components/*` | other infrastructure, `@/lib/server/*`, `@adnova/database`                                             |

Infrastructure files start with `import "server-only";`, except browser-safe adapters, which are named
`*-client.ts` (for example `auth/infrastructure/auth-client.ts`).

The **composition root** `apps/web/src/lib/server/services.ts` wires infrastructure adapters into services. Nothing
else constructs repositories for production use.

## Public interfaces

- Code outside a module imports **only** `@/modules/<name>` (server entry: services, schemas, types) or
  `@/modules/<name>/client` (client entry: client components, client adapters).
- Inside a module, use relative imports. Never import your own `index.ts`, which creates cycles.
- Export deliberately: types, the service factory, input schemas and repository classes for the composition root.
  Do not export helpers "just in case".

## Cross-module collaboration

- A module uses another module's **public service**, not its tables. Example: `workspaces` calls
  `OrganizationService.requireAccess` instead of querying memberships.
- Dependencies between modules must not form cycles. If two modules need each other, the shared concept belongs
  in a lower module or a package.

## Apps and packages

- `packages/*` and `tooling/*` never import from `apps/*` and never use the `@/` alias.
- `apps/web` and `apps/worker` never import each other. Shared code moves into a package.
- `packages/permissions` and `packages/shared` are pure: no Next.js, React, Prisma, BullMQ or ioredis.
- Put code in a **package** when both apps need it, or when it is infrastructure-agnostic. Put it in a **module** when
  it is a business capability. When the worker needs a module's logic, extract its domain/application into a package.

## Presentation and configuration

- `app/**`, `components/**` and `modules/*/ui/**` never import `@adnova/database`, Prisma, queues or `@/lib/server/db`.
  Pages get data from module services through `@/lib/server/services`.
- `"use client"` files never import `server-only`, `@/lib/server/*`, a module's `index.ts`, non-client
  infrastructure, `next/headers`, `next/server`, Node built-ins, or server packages (`@adnova/{database,logger,queue,config}`,
  `pino`, `pg`, `bullmq`, `ioredis`, `better-auth` server entries).
- Only configuration boundaries read `process.env`:
  - `apps/web/src/lib/server/env.ts` and `apps/web/src/lib/public-env.ts`;
  - `apps/web/src/instrumentation.ts` (only `NEXT_RUNTIME`, which Next.js itself sets);
  - `apps/worker/src/index.ts`;
  - tool configuration files, the seed script, the test harness and tooling.

## Enforcement

| Rule                                          | Enforced by                                                                                        |
| --------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| Public module entry points (alias)            | ESLint `no-restricted-imports` (editor feedback)                                                   |
| Public module entry points (alias + relative) | `pnpm check:architecture` · `module-public-api`                                                    |
| Layer direction inside modules                | `pnpm check:architecture` · `module-layers`; ESLint for domain purity                              |
| No database in presentation                   | `pnpm check:architecture` · `presentation-data-access`                                             |
| Client/server separation                      | `pnpm check:architecture` · `client-boundary`, `server-only-marker`; Next.js build (`server-only`) |
| Configuration access                          | `pnpm check:architecture` · `env-access`                                                           |
| No secret-looking `NEXT_PUBLIC_*`             | `pnpm check:architecture` · `public-env-secret`; runtime guard in `@adnova/config`                 |
| Suppressions need reasons                     | `pnpm check:architecture` · `lint-suppression`; ESLint unused-directive check                      |
| Package and app independence                  | `pnpm check:architecture` · `package-boundary`                                                     |
| No cycles                                     | ESLint `import-x/no-cycle`                                                                         |
| Component hierarchy                           | `pnpm check:architecture` · `component-hierarchy`                                                  |
| Design tokens in presentation code            | `pnpm check:architecture` · `design-tokens`                                                        |
| No unreviewed destructive migrations          | `pnpm check:architecture` · `migration-safety`; `pnpm check:pr` (applied migrations immutable)     |

The checker lives in `tooling/architecture`. Its exceptions are listed, each with its reason, in
`tooling/architecture/src/config.ts`. Add an exception only with a reason a reviewer accepts. Never weaken a rule to
make code pass.

## When to split a service out

Not yet. Splitting is warranted only when a module needs independent scaling that the worker cannot provide, a
different runtime, or independent deploys for team ownership. These boundaries keep that extraction mechanical. See
[ADR 0001](../decisions/0001-modular-monolith.md).
