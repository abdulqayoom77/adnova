# Local setup

## Prerequisites

- **Node.js 26**: `nvm use` reads `.nvmrc`.
- **pnpm 12**: `corepack enable`. The exact version is pinned in `package.json` (`packageManager`).
- **Docker** with Compose: local PostgreSQL 18 and Redis 8.

## First run

```bash
pnpm install                 # also installs git hooks (husky)
cp .env.example .env
# edit .env: set AUTH_SECRET to the output of `openssl rand -base64 32`
docker compose up -d         # postgres :5432 (creates adnova + adnova_test), redis :6379
pnpm db:migrate              # applies migrations and generates the Prisma client
pnpm db:seed                 # optional: demo organization + workspace
pnpm dev
```

| Service       | URL                                |
| ------------- | ---------------------------------- |
| Web           | http://localhost:3000              |
| Web health    | http://localhost:3000/api/health   |
| Worker health | http://localhost:3001/health/ready |
| Prisma Studio | `pnpm db:studio`                   |

Docker binds PostgreSQL and Redis to `127.0.0.1` only. Their credentials are for local use and must never
be reused anywhere else.

## Without Docker

**PostgreSQL:** Prisma ships a local development server (PGlite, PostgreSQL compiled to WebAssembly):

```bash
pnpm --filter @adnova/database exec prisma dev --name adnova --detach
pnpm --filter @adnova/database exec prisma dev ls      # shows the connection URL and port
```

Point `DATABASE_URL` at the printed TCP URL with database `adnova`, and point `TEST_DATABASE_URL` at
the same server with database `adnova_test` (create it first). Append `?sslmode=disable`. To stop it:

```bash
pnpm --filter @adnova/database exec prisma dev stop adnova
```

PGlite is very close to PostgreSQL but not identical. CI always runs against real PostgreSQL.

**Redis:** the web app does not need Redis today. The worker does: install Redis natively (or Memurai on
Windows), or use a managed instance for development.

## Everyday commands

```bash
pnpm dev                    # web + worker
pnpm check                  # what CI's quality job runs (minus integration/e2e)
pnpm test:integration       # needs TEST_DATABASE_URL
pnpm test:e2e               # Playwright; reuses a running `pnpm dev`
pnpm db:migrate --name add_brands   # new migration after editing schema.prisma
```

First Playwright run: `pnpm --filter @adnova/web exec playwright install chromium`.

## Troubleshooting

| Symptom                                                        | Fix                                                                               |
| -------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| `Invalid web server environment configuration: - AUTH_SECRET…` | Set it in the root `.env` (32+ characters). See [environment.md](environment.md). |
| `Cannot find module '…/generated/prisma'`                      | `pnpm db:generate`                                                                |
| Integration tests refuse to run                                | The database name in `TEST_DATABASE_URL` must contain `test`.                     |
| Worker logs `ECONNREFUSED 6379`                                | Redis is not running.                                                             |
| Hooks did not run on commit                                    | `pnpm install` (runs `husky` via `prepare`).                                      |
