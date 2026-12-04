---
paths:
  - "apps/web/src/modules/auth/**"
  - "apps/web/src/modules/organizations/**"
  - "apps/web/src/lib/server/**"
  - "apps/web/src/lib/api/**"
  - "apps/web/src/lib/security/**"
  - "apps/web/src/proxy.ts"
  - "apps/web/src/app/api/**"
  - "packages/config/**"
  - "packages/permissions/**"
  - ".github/**"
  - ".env.example"
---

# Security and authorization rules

Model: `docs/security/overview.md`. Pre-merge list: `docs/security/checklist.md`.

- **Authentication** is checked on the server against the database: `requireActor()` (APIs, server actions) and
  `requireUserForPage()` (pages). The proxy's cookie check is only a redirect optimisation.
- **Authorization:**
  - check permissions from `@adnova/permissions`, never role names;
  - use the narrowest permission;
  - add new permissions to `catalogue.ts`, grant them in `roles.ts`, and update the policy tests.
- **Tenant isolation:** non-members get `NOT_FOUND` (404), not `FORBIDDEN`, so tenants cannot be enumerated.
  Every new tenant-owned resource gets cases in `tenant-isolation.int.test.ts`.
- Member management: use `canManageMember` (role changes) and `canRemoveMember` (removal), plus the rules in
  `modules/organizations/domain/member-management.ts`:
  - non-owners manage only members ranked below them and assign only roles below their own;
  - owners may manage anyone, including other owners, and may assign `ADMIN`;
  - `OWNER` is never assigned (no ownership transfer);
  - the last active owner can never be demoted, removed or leave, also under concurrent requests (organization
    row lock);
  - rank violations are `403`; self-change and last-owner violations are `409`.
- **Secrets:**
  - env only, validated in `packages/config`, read only at configuration boundaries;
  - never put them in `NEXT_PUBLIC_*`, client components, logs, error messages, fixtures or screenshots;
  - rotating `AUTH_SECRET` signs everyone out.
- Do not weaken the following without an ADR:
  - security headers or CSP (`lib/security/headers.ts`);
  - cookie settings, or Better Auth rate limits;
  - `safeRedirectPath`;
  - workflow permissions (`contents: read` default, pinned SHAs, `persist-credentials: false`, no
    `pull_request_target`).
- Never interpolate `${{ github.event.* }}` into `run:` scripts. Pass the value through `env:`.
- Never add development bypasses, fake users or "skip auth" flags.
- Any change here must be called out under **Security impact** in the PR.
