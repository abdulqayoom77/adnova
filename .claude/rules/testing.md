---
paths:
  - "**/*.test.ts"
  - "**/*.test.tsx"
  - "**/*.int.test.ts"
  - "**/*.spec.ts"
  - "**/tests/**"
  - "**/vitest*.ts"
  - "apps/web/playwright.config.ts"
---

# Testing rules

Standard: `docs/architecture/testing-rules.md`. Strategy: `docs/development/testing.md`.

- `*.test.ts(x)` unit tests: no network, no database, no real time. Inject fakes through service factories; do not
  mock Prisma.
- `*.int.test.ts` integration tests:
  - use real PostgreSQL via `TEST_DATABASE_URL`, whose database name must contain "test";
  - call `resetTestDatabase()` in `beforeEach`;
  - give data unique suffixes.
- `*.spec.ts` Playwright tests: user-visible flows via roles and labels; `@example.test` emails.
- **Authorization- and tenant-sensitive code always gets integration tests.** For each operation, prove:
  - the permitted member succeeds;
  - an under-privileged member gets `FORBIDDEN`;
  - a non-member gets `NOT_FOUND`;
  - data from another organization is never returned.
- Test behaviour, not implementation: assert results, envelopes and visible UI, not private calls.
- A bug fix includes a test that fails without the fix.
- Never `.skip`, `.only`, loosen an assertion or add retries to get green. Fix the cause. If something must be
  quarantined, name it and justify it in the PR.
- Tests never call real third-party services.
