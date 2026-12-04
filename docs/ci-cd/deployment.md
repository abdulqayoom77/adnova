# Deployment

**Status: not configured.** `deploy.yml` is a placeholder that runs after green CI on `main` and deploys
nothing. No hosting provider, credentials or environment has been chosen yet.

## What a deployment needs

| Component  | Requirement                                                              |
| ---------- | ------------------------------------------------------------------------ |
| Web        | Node.js 26 runtime for `next start` (or a Next.js-native platform)       |
| Worker     | Long-running Node.js process (`node dist/index.js`); not serverless      |
| PostgreSQL | Managed Postgres 16+ with TLS, backups, point-in-time recovery           |
| Redis      | Managed Redis with TLS, persistence and the `noeviction` policy (BullMQ) |
| Storage    | Cloudflare R2 bucket (when the assets module ships)                      |

The worker requires a host that runs persistent processes. Pure serverless hosting fits only the web app.

## Turning the placeholder into a deployment

1. Create a GitHub **Environment** `production` with required reviewers. Store provider credentials as
   environment secrets, preferably through **OIDC federation** rather than long-lived keys.
2. Add `environment: production` to the deploy job. Grant `id-token: write` only to that job if you use OIDC.
3. Reuse the exact artifacts from the CI run (`worker-dist-<sha>`, `web-next-<sha>`), or build a container image
   once and promote it. Do not rebuild different code than was tested.
4. Run `pnpm db:deploy` as a gated step **before** releasing new code. Migrations must be backward-compatible
   with the running version (expand → migrate → contract).
5. Release the web app and the worker. Drain the worker gracefully: it handles `SIGTERM` within 25 s.
6. Smoke-test `GET /api/health` (expect 200) and the worker's `/health/ready`, and roll back automatically on
   failure.
7. Record the deployed SHA, and notify on success or failure.

Set production environment variables from [environment.md](../development/environment.md). Use separate
secrets per environment, and `NEXT_PUBLIC_APP_URL` must be set at **build** time.

## Preview environments

When a host is chosen, add per-PR previews. They get their own database (branching or ephemeral) and never
use production data or production secrets.
