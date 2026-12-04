# Testing strategy

Three layers. Each has its own file suffix, command and CI job.

| Layer       | Files                          | Command                 | Runs against                            | CI job        |
| ----------- | ------------------------------ | ----------------------- | --------------------------------------- | ------------- |
| Unit        | `*.test.ts(x)`                 | `pnpm test:unit`        | Nothing external: pure functions, fakes | `quality`     |
| Integration | `*.int.test.ts`                | `pnpm test:integration` | Real PostgreSQL (`TEST_DATABASE_URL`)   | `integration` |
| End-to-end  | `apps/web/tests/e2e/*.spec.ts` | `pnpm test:e2e`         | Production build + PostgreSQL, Chromium | `e2e`         |

## Unit tests (Vitest)

- Domain rules, permission policy, env parsing, validation schemas, API helpers, security headers, job routing.
- Application services are tested with **in-memory fake repositories**, injected through their factory
  functions (e.g. `organization-service.test.ts`). No mocking of Prisma.
- React components: Testing Library in jsdom (`// @vitest-environment jsdom` per file). Test behaviour that
  users see, by role and label.

## Integration tests

- Use a **dedicated test database**. The harness refuses any `TEST_DATABASE_URL` whose database name does not
  contain `test`, so tests can never truncate development or production data.
- Global setup runs `prisma migrate deploy` against the test database, so migrations are tested on every run.
- Each test starts from a clean state (`resetTestDatabase()` truncates all tables) and creates its own data
  with unique suffixes. Files run sequentially.
- **Tenant isolation is a release gate.** `apps/web/tests/integration/tenant-isolation.int.test.ts` proves
  through the real services and repositories that:
  - non-members get `NOT_FOUND`, not `FORBIDDEN`, so organizations cannot be enumerated;
  - suspended memberships and suspended organizations lose access;
  - workspaces cannot be listed or created in another organization, and lookups by id never cross organizations;
  - members without a permission get `FORBIDDEN`;
  - each user's organization list contains only their own organizations;
  - the Prisma `OrganizationRole` enum matches the permissions package.

  Every new tenant-owned resource adds cases here.

## End-to-end tests (Playwright)

- CI builds the app and runs `next start`. Locally, Playwright reuses a running `pnpm dev` server or starts one.
- `smoke.spec.ts`: homepage, security headers and request id, 404 page, auth redirect, forged session
  cookie rejected, API 401 envelope, liveness.
- `auth-flow.spec.ts`: sign up → create organization → sign out → protected route redirects, plus wrong-password
  handling. These tests skip themselves (they do not pass silently) when `/api/health` reports no database.
- Test users use unique `@example.test` addresses. E2E databases are disposable.

## Rules

- A bug fix includes a test that fails without the fix.
- Never weaken an assertion, add `.skip`, or retry-until-green to get a red build through. Fix the cause or
  open an issue and quarantine the test explicitly in the PR.
- Tests never call real third-party services. Put the integration behind a port and test against a fake.
- CI writes JUnit reports (`reports/*.xml`) and the Playwright HTML report as workflow artifacts.
