# Environment variables

Locally, **one `.env` file at the repository root** configures everything. Next.js loads it in
`next.config.ts`, the worker with `node --env-file-if-exists`, Prisma in `prisma.config.ts`, and
integration tests in `vitest.shared.ts`. Deployed environments inject variables through the platform's
secret manager; there is no `.env` file in production.

Every runtime validates its variables with Zod (`packages/config`) when the value is first used and fails
with a message that lists variable **names**, never values. Blank values count as unset.

## Reference

| Variable                    | Used by                | Required | Notes                                                                                 |
| --------------------------- | ---------------------- | -------- | ------------------------------------------------------------------------------------- |
| `NODE_ENV`                  | all                    | no       | `development` (default) · `test` · `production`                                       |
| `LOG_LEVEL`                 | web, worker            | no       | `fatal`…`trace`, default `info`                                                       |
| `APP_URL`                   | web (server)           | **yes**  | Canonical URL; Better Auth base URL and trusted origin                                |
| `NEXT_PUBLIC_APP_URL`       | web (browser)          | **yes**  | Public copy of the URL. **Inlined at build time.**                                    |
| `AUTH_SECRET`               | web (server)           | **yes**  | ≥ 32 chars; signs sessions. `openssl rand -base64 32`. Rotate = all users signed out. |
| `DATABASE_URL`              | web, worker, Prisma    | **yes**  | `postgresql://…`                                                                      |
| `TEST_DATABASE_URL`         | integration tests      | tests    | Database name **must contain `test`**; it is truncated between tests                  |
| `REDIS_URL`                 | worker (web: optional) | worker   | `redis://` or `rediss://` (TLS)                                                       |
| `WORKER_CONCURRENCY`        | worker                 | no       | Jobs processed in parallel per queue, default 5                                       |
| `WORKER_HEALTH_PORT`        | worker                 | no       | Health server port, default 3001                                                      |
| `STORAGE_ACCOUNT_ID`        | web, worker            | no*      | Cloudflare R2. *All four `STORAGE_*` or none                                          |
| `STORAGE_ACCESS_KEY_ID`     | web, worker            | no*      |                                                                                       |
| `STORAGE_SECRET_ACCESS_KEY` | web, worker            | no*      | Secret                                                                                |
| `STORAGE_BUCKET`            | web, worker            | no*      |                                                                                       |
| `SENTRY_DSN`                | web, worker            | no       | Error monitoring; not wired to the SDK yet                                            |
| `EMAIL_PROVIDER`            | web (server)           | no       | `disabled` (default) · `dev-outbox` · `resend`. See below                             |
| `EMAIL_FROM`                | web (server)           | resend   | Sender on a verified domain, e.g. `ADNOVA <team@mail.example.com>`                    |
| `RESEND_API_KEY`            | web (server)           | resend   | Secret                                                                                |
| `DEV_OUTBOX_DIR`            | web (server)           | no       | Folder for `dev-outbox`, default `.dev-outbox` (git-ignored)                          |

## Email

Outbound email goes through one port with three adapters, chosen by `EMAIL_PROVIDER`
([ADR 0007](../decisions/0007-email-delivery-before-custom-domain.md)):

- **`disabled`** (default): nothing is sent. Invitations are delivered by copy link only. Production uses this
  until a sending domain is verified, because `*.vercel.app` cannot be verified with any provider.
- **`dev-outbox`**: each email is written as `.json` and `.html` to `DEV_OUTBOX_DIR`, relative to the web
  app's working directory (`apps/web/.dev-outbox/` under `pnpm dev`). Use it to see invitation emails locally.
  Validation **refuses it when `NODE_ENV=production`**. The files contain working invite links, so do not share
  them.
- **`resend`**: sends through Resend. Validation requires `RESEND_API_KEY` and `EMAIL_FROM`.

Copy-link invitations work in every mode.

## Rules

- **Browser exposure.** Only `NEXT_PUBLIC_*` variables reach the browser. They are public by definition,
  so never put a secret in one. When the server configuration is first loaded, `assertNoSecretsInPublicEnv`
  refuses to continue if a `NEXT_PUBLIC_` name looks secret (`SECRET`, `PASSWORD`, `PRIVATE`, `TOKEN`,
  `ACCESS_KEY`, `API_KEY`, `CREDENTIAL`).
- **Build-time inlining.** `NEXT_PUBLIC_*` values are baked into the bundle at build time, so changing
  them requires a rebuild. Server variables are read at runtime, and the build needs none of them.
- **Adding a variable:**
  1. Add it to the schema in `packages/config/src/schemas.ts`.
  2. Add it to `.env.example` with a comment.
  3. Add it to this table.
  4. If a build reads it, add it to the `build.env` list in `turbo.json`. Turborepo's strict env mode hides
     undeclared variables from tasks.
- **Never commit `.env`.** `.gitignore` excludes `.env*` except `.env.example`, and Gitleaks scans every
  push.
- **Separate secrets per environment.** Development, preview and production never share `AUTH_SECRET`,
  database credentials or storage keys.
