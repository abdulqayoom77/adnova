# Pull request governance

How changes reach `main`: branch strategy, the checks every pull request runs, risk classification, review,
merging and the merge queue. GitHub settings that enforce this are in [branch protection](branch-protection.md).

## Branch strategy

ADNOVA uses **trunk-based development on `main`**. There is no `develop` branch. With one maintainer and every
change gated by CI, an integration branch would add a second place for drift and a second merge without catching
anything the PR checks miss. Revisit this (with an ADR) if there are ever several release trains to stabilise.

| Branch       | Purpose                                                  |
| ------------ | -------------------------------------------------------- |
| `main`       | Production-ready. Changes arrive only via pull requests. |
| `feature/*`  | New features                                             |
| `fix/*`      | Bug fixes                                                |
| `hotfix/*`   | Urgent production fixes (same checks; reviewed first)    |
| `refactor/*` | Refactoring without behaviour change                     |
| `chore/*`    | Maintenance and tooling                                  |
| `docs/*`     | Documentation only                                       |
| `ci/*`       | Workflow and CI changes                                  |
| `test/*`     | Tests only                                               |
| `perf/*`     | Performance work                                         |

Names are `<type>/<short-name>`: lowercase letters, digits, `.`, `_`, `-`, with one `/`. Dependabot's
`dependabot/…` branches are accepted as they are. CI enforces the convention (`branch-name` rule).

There is no exemption for hotfixes: they go through the same pull request and the same checks.

## What every pull request runs

All of these run automatically on every pull request into `main`. Nothing (a label, a title, a path) can turn
one off. The aggregate `CI passed` job fails unless every CI job succeeds.

| Area                    | Check                                                                         | Where                                 |
| ----------------------- | ----------------------------------------------------------------------------- | ------------------------------------- |
| **Code quality**        | Prettier                                                                      | `ci.yml` · quality                    |
|                         | ESLint, type-aware, zero warnings (includes unused imports and variables)     | quality                               |
|                         | TypeScript strict (`noUnusedLocals`, `noUnusedParameters`)                    | quality                               |
|                         | Import and architecture boundaries (`pnpm check:architecture`)                | quality                               |
|                         | Circular dependencies (`import-x/no-cycle`)                                   | quality (ESLint)                      |
| **Application**         | Prisma schema validation                                                      | quality                               |
|                         | Migrations apply to an empty database; migrations match the schema (drift)    | integration                           |
|                         | Applied migrations unchanged; destructive SQL needs an approval marker        | pr-governance; quality (architecture) |
|                         | Unit tests                                                                    | quality                               |
|                         | Integration and tenant-isolation tests on PostgreSQL                          | integration                           |
|                         | Web and worker production builds                                              | build                                 |
|                         | Playwright end-to-end tests                                                   | e2e                                   |
| **Security**            | Dependency audit (high and above)                                             | `security.yml` · audit                |
|                         | Secret scan of the full history (Gitleaks)                                    | security · secrets                    |
|                         | CodeQL `security-extended`                                                    | security · codeql ¹                   |
|                         | Dependency review (vulnerabilities, licences)                                 | security · dependency-review ¹        |
|                         | Server/client boundary, `server-only` markers, env access, public-env secrets | quality (architecture)                |
|                         | Security-sensitive changes: risk declared, security checklist not skipped     | pr-governance                         |
| **Component quality**   | Component hierarchy (primitives, shared, feature)                             | quality (architecture)                |
|                         | Accessibility: jsx-a11y strict (lint) and axe WCAG 2.1 AA in both themes      | quality (ESLint); e2e                 |
|                         | Behaviour tests for changed interactive components                            | pr-governance                         |
|                         | Design tokens: no palette, arbitrary or hex colours                           | quality (architecture)                |
|                         | Responsive: no horizontal overflow at 375px                                   | e2e                                   |
| **Pull request itself** | Title is a Conventional Commit (it becomes the squash commit)                 | pr-governance                         |
|                         | Branch name; risk declaration; integration tests for high-risk data changes   | pr-governance                         |

¹ Skipped on a private repository without GitHub Advanced Security; see [workflows](workflows.md#securityyml).

**Dead code.** Unused locals, parameters, imports and variables fail TypeScript and ESLint. Unused _exports_
and files are not detected automatically: a tool for that (knip) was considered and not adopted, because it would
add a dependency and configuration for a codebase this size. Reviewers check for dead code instead.

Run the PR-level checks locally with `pnpm check:pr` (it compares your branch with `origin/main`; the checks
that read the PR description only run in CI).

## Risk classification

CI classifies every pull request from its changed paths (`tooling/architecture/src/governance.ts`) and writes the
result, with the high-risk areas touched, to the job summary. The author also ticks a level in the PR template.
**CI fails if the declared level is lower than the computed one**, so the classification cannot be talked down.
Declaring a higher level is always allowed.

| Level      | Paths                                                                                    |
| ---------- | ---------------------------------------------------------------------------------------- |
| **Low**    | Documentation, Markdown, `.claude/`, issue/PR templates, public assets, CSS              |
| **Medium** | Everything else: feature code, reusable components, dependencies                         |
| **High**   | Areas listed below. One high-risk file makes the whole PR high risk (renames count both) |

High-risk areas:

- **Authentication and sessions:** `modules/auth`, `proxy.ts`, `app/api/auth`.
- **Authorization and tenant isolation:** `packages/permissions`, `modules/organizations`, the tenant-isolation suite.
- **Billing and payments:** `modules/{billing,payments}` and their API routes.
- **File uploads and storage:** `packages/storage`, `modules/{assets,uploads}`.
- **Database schema and migrations:** `schema.prisma`, `prisma/migrations`.
- **External integrations and webhooks:** `modules/{integrations,webhooks}`, webhook routes.
- **Security configuration:** `lib/security`, `lib/api`, `lib/server/{env,rate-limit,audit}.ts`,
  `next.config.ts`, `packages/config`, `.github/workflows`, `.github/actions`, `CODEOWNERS`,
  `tooling/architecture`, `pnpm-workspace.yaml`.

Modules that do not exist yet are listed so that they are high risk from their first commit.

### What high risk requires

1. **Integration tests.** A change to non-test code in a data-guarding area (all high-risk areas except security
   configuration) must add or change a `*.int.test.ts`. For data paths, that means tenant-isolation cases. If
   tests genuinely do not apply, the author writes `No integration tests because: <reason>` in the description.
   CI accepts it, and **the reviewer must verify it**: a weak reason is a reason to request changes.
2. **The security checklist.** CI rejects a high-risk PR that ticks "changes none of the security-sensitive
   areas". The expanded checklist in the template must be completed.
3. **Extra review.** See [review requirements](#review-requirements).

Labels are not used for classification and **no label can bypass a check**. Every required check runs on every
pull request regardless of labels.

## Review requirements

| Requirement                                       | Normal PR | High-risk PR                         |
| ------------------------------------------------- | --------- | ------------------------------------ |
| Approving reviews (with ≥ 2 maintainers)          | 1         | 2 where practical                    |
| Code-owner review (once CODEOWNERS names owners)  | ✅        | ✅                                   |
| All conversations resolved                        | ✅        | ✅                                   |
| Stale approvals dismissed on new commits          | ✅        | ✅                                   |
| Approval of the most recent push                  | ✅        | ✅                                   |
| All required checks passing, branch up to date    | ✅        | ✅                                   |
| Reviewer reads the risk summary and justification | ✅        | ✅ plus `docs/security/checklist.md` |

GitHub sets one approval count per ruleset or branch, not per path. The "2 for high risk" rule is therefore met
by assigning high-risk paths to a CODEOWNERS team of at least two people (code-owner review plus the general count)
and, until then, by reviewers following this table.

### The solo-maintainer limitation

Today ADNOVA has **one maintainer**. GitHub does not let authors approve their own pull requests, and an
approval from a second account controlled by the same person would not be independent review. So, honestly:

- **No independent review is possible yet.** Required approvals stay at **0**, because 1 would block every
  merge. All automated checks remain required.
- There are **no code owners**. `.github/CODEOWNERS` is a commented template. No reviewers are invented.
- The author self-reviews against the PR checklist and the risk summary. This is not a substitute for review, and
  it is not described as one.
- When a second maintainer joins: fill in CODEOWNERS (high-risk paths first), set required approvals to 1,
  enable code-owner review and "require approval of the most recent push". See
  [branch protection](branch-protection.md#when-a-second-maintainer-joins).

## Merge strategy

- **Squash merge only.** One commit per PR on `main`. Its message is the PR title (a Conventional Commit,
  checked by CI) and its body is the PR description.
- **Linear history** required. Merge commits and rebase merges are disabled.
- **Delete the head branch** after merge (automatic once the repository setting is on).
- **Focused PRs.** One feature, fix or refactor per PR. Do not mix a refactor with a feature; split it.
- **No automatic merging because CI passed.** Auto-merge stays disabled. A person decides to merge after reading
  the change, the risk summary and the checks. Bots never merge.
- Revert, never force-push, when a merged change breaks `main`.

## Merge queue

**Evaluation: not available, and not needed yet.**

- GitHub's merge queue is only available to repositories owned by an **organization** (public repositories, or
  private ones on GitHub Enterprise Cloud). ADNOVA is a private repository owned by a **personal account**, so the
  queue cannot be enabled at any plan level without moving the repository into an organization.
- A merge queue earns its keep when several PRs per hour compete for `main`. With one maintainer, PRs land one at
  a time.

**The alternative in use:** a required, up-to-date branch. "Require branches to be up to date before merging"
means a PR cannot merge until it contains the current `main` and its checks have passed on that combination. Two
incompatible PRs cannot both merge: after the first lands, the second must update and pass again. That gives
the same guarantee as a queue, at the cost of manual updates, which is fine at this volume. Pushes to `main` also
re-run the full CI and security workflows on the merged commit.

**Ready for a queue later.** `ci.yml` and `security.yml` already run on `merge_group`, so moving the repository to
an organization and enabling the queue needs no workflow change:

- every code check (quality, integration, build, e2e, security) runs on the merge-group commit, the exact commit
  that would land;
- `pr-governance` runs only on pull requests: it checks the PR (title, description, changed paths), which a merge
  group does not have, and it already passed before the PR could enter the queue;
- `CI passed` reports on merge-group commits too, so the same required check gates the queue.

Queue settings to use then: merge method squash, build concurrency 5, minimum group size 1, "only merge
non-failing pull requests", status-check timeout 60 minutes, required check `CI passed` plus the security checks.
