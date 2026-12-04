<!--
Title = squash-commit message, checked by CI: `type(scope): imperative summary`
e.g. `feat(organizations): add member invitations`. Branch: `<type>/<short-name>`.
Keep the PR focused: one feature, fix or refactor. See docs/ci-cd/pull-request-governance.md.
-->

## What and why

<!-- What does this change do, and why is it needed? Link the issue. Call out breaking changes. -->

## Risk

<!--
Tick exactly one. CI computes the risk from the changed paths and fails if you declare less.
High = auth, authorization, tenant isolation, billing/payments, uploads, migrations,
external integrations, security configuration or CI. High-risk changes need integration tests,
the security checklist below and, once there is a second maintainer, a second reviewer.
-->

- [ ] **Low**: documentation, copy or isolated styling
- [ ] **Medium**: feature work or reusable components
- [ ] **High**: security-, tenant- or data-sensitive (areas listed above)

<!--
High-risk code without new or changed *.int.test.ts? Replace this comment with one line, for the
reviewer to verify:
No integration tests because: <reason, at least 20 characters>
-->

## How it was tested

<!-- Commands you ran and what they printed. Paste real output for anything non-obvious. -->

- [ ] `pnpm check` (format, lint, typecheck, architecture, Prisma validate, unit tests)
- [ ] `pnpm test:integration` (required when data access, authorization or the schema changed)
- [ ] `pnpm build` / `pnpm test:e2e` (required for user-facing changes; includes axe and 375px checks)
- [ ] Checked manually; describe below

## Review checklist

<!-- Tick what applies. Leave an unticked item with a note rather than ticking it untrue. -->

**Architecture**

- [ ] Module boundaries respected; cross-module imports use public entry points only
- [ ] No business logic in UI components or route handlers
- [ ] Responsibilities sit in the right layer (domain / application / infrastructure / ui)
- [ ] No unnecessary complexity or speculative abstraction

**Code quality**

- [ ] Types are safe and explicit: no `any`, `@ts-ignore`, unproven `!` or `as unknown as`
- [ ] Errors are typed `AppError`s and handled at the boundary
- [ ] No duplicated logic; naming and folder conventions followed
- [ ] No new dependency, **or** it is justified below

**Components** (if UI changed)

- [ ] Existing shared components reused (inventory in `docs/architecture/component-standards.md`)
- [ ] Design tokens only; responsive at 375px and desktop; light and dark themes
- [ ] Keyboard and screen-reader support (labels, focus, `aria-*`)
- [ ] Loading, error, empty, disabled and success states handled
- [ ] Interactive components have behaviour tests (CI requires a sibling `*.test.tsx`)

**Database** (if the schema or queries changed)

- [ ] Schema change has a new migration; no applied migration edited (CI enforces both)
- [ ] Indexes and constraints fit the new query patterns; collections paginated
- [ ] Multi-step writes use `$transaction`
- [ ] Every tenant-owned query filters by `organizationId`, including lookups by id
- [ ] Destructive change uses expand → migrate → contract; rollback strategy described below

**Security**

- [ ] Authentication required where appropriate (`requireActor` / `requireUserForPage`)
- [ ] Authorization checked on the server via `requireAccess` with the narrowest permission
- [ ] Organization membership validated; another tenant cannot read or change this data
- [ ] Secrets and sensitive values protected (not in `NEXT_PUBLIC_*`, client code, logs, errors)
- [ ] All external input validated with Zod

**Testing**

- [ ] Unit tests for new behaviour; a bug fix has a test that fails without it
- [ ] Integration tests for data access; authorization and tenant-isolation cases for new data paths
- [ ] E2E specs updated for changed user flows
- [ ] No `.only`, `.skip`, loosened assertions or added retries

**Documentation**

- [ ] API or architecture changes documented; ADR for architectural decisions
- [ ] New env vars in `.env.example`, the Zod schema and `docs/development/environment.md`
- [ ] Breaking changes explained above

## Security impact

<!-- Required. CI rejects "none" when the changed paths are high risk. -->

- [ ] This PR changes **none** of the security-sensitive areas below

<details>
<summary>Security-sensitive change checklist (complete if any area applies)</summary>

Areas: authentication/sessions, permissions/roles, tenant scoping, API input handling, secrets/env, security
headers/CSP, file upload/storage, payments/webhooks, GitHub workflows, dependencies with install scripts.

- [ ] Threat considered: who could misuse this, and what stops them?
- [ ] Authorization is enforced server-side in the service, not only hidden in the UI
- [ ] Untrusted input validated with Zod; redirect targets pass `safeRedirectPath`
- [ ] No secret in `NEXT_PUBLIC_*`, client code, logs, errors, fixtures or screenshots
- [ ] Webhooks/payments verify signatures and are idempotent
- [ ] Workflows keep least-privilege `permissions`, pinned action SHAs, no `pull_request_target`, no `${{ }}` in `run:`
- [ ] Security-relevant actions recorded with `recordAuditEvent`
- [ ] Reviewed against `docs/security/checklist.md`

</details>

## Screenshots

<!-- UI changes: before / after, light and dark, mobile and desktop. -->
