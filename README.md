# ADNOVA

**The Creative Operations & Intelligence Platform:** one workspace for every creative and every campaign.

This repository holds the production foundation: a TypeScript modular monolith with a Next.js web app,
a background worker and shared packages. It covers authentication, multi-tenant organizations and
workspaces, and the tooling, tests and CI around them. Product modules (brands, campaigns, research,
assets, reviews and so on) are built on top of it.

> **Status:** the foundation is working, tested and in early development. It is **not production-ready.**
> See [Known gaps](#known-gaps).

## Stack

| Concern         | Choice                                                          |
| --------------- | --------------------------------------------------------------- |
| Monorepo        | pnpm workspaces + Turborepo                                     |
| Web             | Next.js (App Router, Turbopack), React, TypeScript (strict)     |
| UI              | Tailwind CSS v4, shadcn/ui (Radix), lucide icons, next-themes   |
| Database        | PostgreSQL + Prisma ORM (driver adapter `pg`), UUIDv7 keys      |
| Auth            | Better Auth (email + password, database sessions)               |
| Validation      | Zod (env, request bodies, job payloads)                         |
| Background jobs | BullMQ on Redis, in a separate worker process                   |
| Storage         | S3-compatible port (Cloudflare R2 adapter planned)              |
| Logging         | pino (structured JSON, secret redaction)                        |
| Testing         | Vitest, Testing Library, Playwright                             |
| Quality         | ESLint (type-aware), Prettier, Husky, lint-staged, commitlint   |
| CI/CD           | GitHub Actions, CodeQL, Gitleaks, Dependabot, dependency review |

## Repository layout

```
apps/
  web/          Next.js app: UI, route handlers (/api/v1), auth, domain modules
  worker/       BullMQ worker: scheduled and background jobs, health endpoints
packages/
  config/       Zod-validated env schemas (public / web server / worker / test)
  database/     Prisma schema, migrations, seed, client factory, test helpers
  logger/       pino logger factory with redaction
  permissions/  permission catalogue + role→permission policy (pure TS)
  queue/        job contracts (Zod payloads) + BullMQ/Redis helpers
  shared/       typed application errors, Actor
  storage/      object-storage port + tenant-scoped key builder
  validation/   shared Zod primitives (ids, slugs, pagination)
docs/           architecture, development, security, CI/CD, ADRs
.github/        workflows, Dependabot, PR template
```

The [architecture overview](docs/architecture/overview.md) has more detail.

## Quick start

Prerequisites: **Node.js 26** (see `.nvmrc`), **pnpm 12** (`corepack enable`), and **Docker** for local PostgreSQL and Redis.

```bash
pnpm install
cp .env.example .env            # then set AUTH_SECRET: openssl rand -base64 32
docker compose up -d            # PostgreSQL 18 + Redis 8 on localhost
pnpm db:migrate                 # apply migrations, generate the Prisma client
pnpm db:seed                    # optional demo organization
pnpm dev                        # web on :3000, worker health on :3001
```

Open http://localhost:3000, create an account and then an organization.

No Docker? See [local setup](docs/development/setup.md#without-docker).

## Commands

| Command                   | What it does                                                            |
| ------------------------- | ----------------------------------------------------------------------- |
| `pnpm dev`                | Run web and worker in watch mode                                        |
| `pnpm build`              | Production build of every app                                           |
| `pnpm lint`               | ESLint across the workspace (zero warnings allowed)                     |
| `pnpm typecheck`          | `tsc --noEmit` in every package                                         |
| `pnpm test`               | Unit and integration tests                                              |
| `pnpm test:unit`          | Fast tests: no network, no database                                     |
| `pnpm test:integration`   | Tests against a real PostgreSQL (`TEST_DATABASE_URL`)                   |
| `pnpm test:e2e`           | Playwright browser tests against the web app                            |
| `pnpm format`             | Format everything with Prettier                                         |
| `pnpm format:check`       | Verify formatting (CI)                                                  |
| `pnpm check`              | format:check + lint + typecheck + architecture + Prisma validate + unit |
| `pnpm check:architecture` | Module boundaries, layering, client/server separation, env access       |
| `pnpm check:pr`           | PR governance: branch name, risk, migrations, required tests            |
| `pnpm db:check-drift`     | Fail if the migrated database and `schema.prisma` disagree              |
| `pnpm db:generate`        | Generate the Prisma client                                              |
| `pnpm db:migrate`         | Create/apply a migration in development                                 |
| `pnpm db:deploy`          | Apply pending migrations (CI / deployment)                              |
| `pnpm db:seed`            | Seed demo data (refuses to run in production)                           |
| `pnpm db:studio`          | Open Prisma Studio                                                      |

## Documentation

- [Architecture overview](docs/architecture/overview.md), [module rules](docs/architecture/module-rules.md), [coding standards](docs/architecture/coding-standards.md)
- [Component standards and inventory](docs/architecture/component-standards.md), [API rules](docs/architecture/api-rules.md), [database rules](docs/architecture/database-rules.md), [testing rules](docs/architecture/testing-rules.md)
- [Local setup](docs/development/setup.md), [environment variables](docs/development/environment.md), [testing strategy](docs/development/testing.md)
- [Security model](docs/security/overview.md), [security checklist](docs/security/checklist.md), [SECURITY.md](SECURITY.md)
- [CI/CD workflows](docs/ci-cd/workflows.md), [pull request governance](docs/ci-cd/pull-request-governance.md), [branch protection](docs/ci-cd/branch-protection.md), [deployment](docs/ci-cd/deployment.md)
- [Architecture decision records](docs/decisions/)
- [Contributing](CONTRIBUTING.md), [instructions for Claude Code](CLAUDE.md) (rules in `.claude/rules/`, skills in `.claude/skills/`)

## Known gaps

These are tracked deliberately, not forgotten:

- No hosting provider has been chosen, so `deploy.yml` is a placeholder that deploys nothing.
- Email verification and password reset need a transactional email provider (open decision).
- Sentry is a boundary (`reportError`) only, not wired to the SDK yet.
- The R2 storage adapter is not implemented yet; only the port and key rules exist.
- The rate limiter for custom API routes is in-memory (single instance); Better Auth's own limiter protects auth routes.
- The CSP allows inline scripts; nonce-based CSP is planned ([ADR 0005](docs/decisions/0005-content-security-policy.md)).
- Billing depends on Stripe availability in Pakistan, which is still unresolved.
