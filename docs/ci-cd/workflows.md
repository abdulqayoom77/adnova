# CI/CD workflows

All workflows live in `.github/workflows/`. Shared setup (pnpm from `packageManager`, Node from `.nvmrc`,
pnpm store cache, Turborepo cache, `pnpm install --frozen-lockfile`) is the composite action
`.github/actions/setup`.

Common properties:

- **Least privilege:** `permissions: contents: read` at the workflow level. Jobs widen permissions only where needed
  (CodeQL: `security-events: write`; dependency review: `pull-requests: write`).
- **Pinned actions:** every third-party action is pinned to a full commit SHA, with the version in a comment.
  Dependabot updates the pins.
- **`persist-credentials: false`** on checkout, so the token is not left in `.git/config`.
- **Timeouts** on every job. **Concurrency** cancels superseded PR runs, while runs on `main` always finish.

## `ci.yml`: quality gate

Triggers: pull requests into `main`, pushes to `main`, manual.

| Job           | Steps                                                                                                   |
| ------------- | ------------------------------------------------------------------------------------------------------- |
| `quality`     | format check → Prisma validate → lint → typecheck → unit tests → upload JUnit                           |
| `integration` | PostgreSQL 18 service → migrations (global setup) → integration tests incl. tenant isolation → JUnit    |
| `build`       | `pnpm build` (web + worker). **On `main`:** uploads `worker-dist-<sha>` and `web-next-<sha>` (30 days)  |
| `e2e`         | PostgreSQL service → throwaway `AUTH_SECRET` → `db:deploy` → web build → Chromium → Playwright → report |
| `ci-success`  | Fails unless every job above succeeded. **This is the single required status check.**                   |

The build needs no runtime secrets. Authenticated routes are dynamic and read configuration per request.

## `security.yml`

Triggers: PRs into `main`, pushes to `main`, weekly (Monday 03:17 UTC), manual.

| Job                 | What                                                                                   |
| ------------------- | -------------------------------------------------------------------------------------- |
| `advanced-security` | Decides whether the two Advanced Security jobs below run (see note)                    |
| `codeql`            | CodeQL `javascript-typescript`, `security-extended` queries, results in Code scanning  |
| `secrets`           | Gitleaks CLI (image pinned by digest) over the **full git history**, findings redacted |
| `audit`             | `pnpm audit --audit-level high` against the lockfile                                   |
| `dependency-review` | PRs only: fails on new high/critical vulnerabilities or GPL/AGPL licences              |

**Private repositories.** Uploading CodeQL results and dependency review both need GitHub Advanced Security
on private repositories (they are free on public ones). On a private repository without it, `codeql` and
`dependency-review` are **skipped**, not failed, and the run shows a notice. Once Advanced Security is
enabled, set the repository variable `ADVANCED_SECURITY_ENABLED` to `true` (Settings → Secrets and
variables → Actions → Variables) to run them. Gitleaks and the dependency audit always run.

## `deploy.yml`: placeholder

Runs after `CI` succeeds on `main` (`workflow_run`) or manually. It **deploys nothing.** It writes a job summary
explaining that no target is configured. See [deployment](deployment.md).

## `dependabot.yml`

- **npm:** weekly. Groups: dev tooling (minor and patch), production patches, Prisma, Next.js, React.
- **GitHub Actions:** weekly, all in one PR.
- **Docker Compose images:** monthly.

## Reports and artifacts

| Artifact                              | From              | Retention                                   |
| ------------------------------------- | ----------------- | ------------------------------------------- |
| `unit-test-reports`                   | quality           | 14 days                                     |
| `integration-test-reports`            | integration       | 14 days                                     |
| `playwright-report`                   | e2e               | 14 days (traces and screenshots on failure) |
| `worker-dist-<sha>`, `web-next-<sha>` | build (main only) | 30 days                                     |

## Running the same checks locally

```bash
pnpm check                 # quality job
pnpm test:integration      # integration job (needs TEST_DATABASE_URL)
pnpm build                 # build job
CI=true pnpm test:e2e      # e2e job, after `pnpm build` (uses `next start`)
```
