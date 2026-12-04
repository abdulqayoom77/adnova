# Testing rules

Rules for every change. The _how_ (layers, tools, commands) is in
[docs/development/testing.md](../development/testing.md).

## What must be tested

| Change                                      | Required tests                                                                       |
| ------------------------------------------- | ------------------------------------------------------------------------------------ |
| Domain rule or pure function                | Unit tests: happy path, edge cases, invalid input                                    |
| Application service                         | Unit tests with in-memory fakes, **including each permission check**                 |
| Repository or query                         | Integration test against PostgreSQL                                                  |
| Anything authorization- or tenant-sensitive | **Integration tests in `tenant-isolation.int.test.ts`** (see below). Never optional. |
| API endpoint                                | Service tests, tenant-isolation cases, 401-envelope smoke test                       |
| Component                                   | Testing Library tests for behaviour, states and keyboard interaction                 |
| User-facing flow                            | Playwright spec                                                                      |
| Schema migration                            | Integration suite passes from an empty database                                      |
| Bug fix                                     | A test that fails without the fix                                                    |
| Architecture rule or tooling                | Unit tests in `tooling/architecture`                                                 |

### Authorization and tenant isolation

For every organization-scoped operation, prove that:

1. a member **with** the permission succeeds;
2. a member **without** the permission gets `FORBIDDEN`;
3. a **non-member** gets `NOT_FOUND`;
4. ids from **another organization** are never found, listed, updated or deleted;
5. suspended memberships and organizations lose access, where the operation applies.

## How tests are written

- **Isolation:**
  - integration tests use the dedicated test database (name contains `test`) and `resetTestDatabase()` in
    `beforeEach`;
  - data gets unique suffixes;
  - tests do not depend on order.
- **Behaviour over implementation:**
  - assert outputs, persisted state, response envelopes and visible UI (roles, labels);
  - do not assert private calls;
  - do not mock Prisma.
- **Determinism:** no real time, randomness or network without control. Inject clocks and suffix generators (see
  `randomSuffix` in the organization service).
- **No third-party calls:** integrations sit behind a port and tests use a fake.
- **Meaningful assertions:** each test fails for a specific reason. Snapshots are not a substitute for assertions.

## Never

- `.only` (CI's Playwright `forbidOnly` rejects it), or `.skip` to get green. A skip whose condition reports a missing
  prerequisite (like the e2e database check) must say why.
- Loosening an assertion, adding retries or increasing timeouts to hide flakiness. Find the race.
- Pointing tests at a non-test database. The harness refuses it, so do not work around that.
- Merging with failing or quarantined tests unless the PR names them, explains why, and links an issue.

## Gates

| Command                 | Runs in CI job | Notes                                                    |
| ----------------------- | -------------- | -------------------------------------------------------- |
| `pnpm test:unit`        | quality        | All packages, apps and tooling                           |
| `pnpm db:check-drift`   | integration    | Migrations match `schema.prisma`                         |
| `pnpm test:integration` | integration    | Includes tenant isolation; applies migrations from empty |
| `pnpm test:e2e`         | e2e            | Production build + PostgreSQL + Chromium; axe and 375px  |
| `pnpm check:pr`         | pr-governance  | Tests required for interactive components and high risk  |

`pnpm check:pr` turns two rows of the table above into CI failures: a changed interactive component without a
sibling `*.test.tsx`, and a high-risk data change without a changed `*.int.test.ts` (or a written justification
that the reviewer verifies). See [pull request governance](../ci-cd/pull-request-governance.md).
