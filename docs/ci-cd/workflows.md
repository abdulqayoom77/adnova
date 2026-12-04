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

Triggers: pull requests into `main`, merge-queue groups (`merge_group`), pushes to `main`, manual.

| Job             | Steps                                                                                                                 |
| --------------- | --------------------------------------------------------------------------------------------------------------------- |
| `quality`       | format check → Prisma validate → lint (incl. jsx-a11y) → typecheck → **architecture validation** → unit tests → JUnit |
| `integration`   | PostgreSQL 18 service → `db:deploy` on an empty database → **drift check** → integration tests incl. tenant isolation |
| `build`         | `pnpm build` (web + worker). **On `main`:** uploads `worker-dist-<sha>` and `web-next-<sha>` (30 days)                |
| `e2e`           | PostgreSQL → throwaway `AUTH_SECRET` → `db:deploy` → web build → Chromium → Playwright incl. axe and 375px → report   |
| `pr-governance` | PRs only: commitlint on the title, then `pnpm check:pr` (branch, risk, migrations, required tests)                    |
| `ci-success`    | Fails unless every job above succeeded (`pr-governance` on PRs). **The single required status check.**                |

The build needs no runtime secrets. Authenticated routes are dynamic and read configuration per request.

**Architecture validation** (`pnpm check:architecture`, `tooling/architecture`) enforces twelve rules:

- module public API, layer direction, no database access in presentation;
- client/server separation, `server-only` markers, configuration access;
- secret-looking `NEXT_PUBLIC_*` names, justified suppressions, and package/app independence;
- component hierarchy, design tokens, and destructive-migration safety.

In CI, violations are annotated on the PR diff. See [module rules](../architecture/module-rules.md#enforcement).

**Drift check** (`pnpm db:check-drift`): `prisma migrate diff` from the migrated database to `schema.prisma`
exits 2 when they differ, i.e. a model change has no migration or a migration was hand-edited.

**PR title.** commitlint checks the title exactly as written, except that on PRs opened by Dependabot its
capitalised `Bump` is lower-cased first (`titleForCommitlint` in `tooling/architecture/src/governance.ts`):
Dependabot cannot be configured to write it otherwise, and every other title rule still applies.

**PR governance** (`pnpm check:pr`, `tooling/architecture/src/governance.ts`) checks the pull request, not single
files: branch name, declared risk against the risk computed from changed paths, no edits to applied migrations,
behaviour tests for changed interactive components, and integration tests for high-risk data changes. It writes
the risk classification to the job summary. Untrusted PR fields (title, body, branch) reach it through `env`.
Rules and rationale: [pull request governance](pull-request-governance.md).

On `merge_group` events every job runs except `pr-governance` (a merge group has no PR description, and the PR
passed it before entering the queue). `CI passed` reports on the merge-group commit, so the same required check
gates the queue.

Required gate coverage: formatting, ESLint, accessibility lint, TypeScript, architecture, Prisma validation,
migration drift, unit tests, integration and tenant-isolation tests, web build, worker build, e2e with
accessibility and responsive checks, and PR governance. All of them feed `CI passed`.

## `security.yml`

Triggers: PRs into `main`, merge-queue groups, pushes to `main`, weekly (Monday 03:17 UTC), manual.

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
pnpm check:pr              # pr-governance job, against origin/main (description checks are CI-only)
pnpm db:check-drift        # drift check, against the migrated DATABASE_URL
pnpm test:integration      # integration job (needs TEST_DATABASE_URL)
pnpm build                 # build job
CI=true pnpm test:e2e      # e2e job, after `pnpm build` (uses `next start`)
```
