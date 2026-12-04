# Security model

## Authentication

**Better Auth** with email + password ([ADR 0004](../decisions/0004-authentication-better-auth.md)).

- **Sessions** are database rows (`session` table) referenced by an HttpOnly cookie with prefix `adnova`
  and `SameSite=Lax`. In production the cookie is also `Secure` and `__Secure-` prefixed. Expiry is 7 days,
  refreshed at most daily. Sign-out deletes the row.
- **Passwords** are hashed by Better Auth (scrypt), 10–128 characters.
- **Rate limiting:** Better Auth's limiter covers `/api/auth/*` (30 requests per 60 s per IP).
- **Email verification is not enforced yet.** It needs a transactional email provider. The switch is the
  `EMAIL_VERIFICATION_REQUIRED` constant in `better-auth.ts`, which drives Better Auth and invitation acceptance
  together, and it must be enabled before public launch
  ([ADR 0007](../decisions/0007-email-delivery-before-custom-domain.md)).
- **There is no development bypass.** Local development signs in through the same flow as production.

### Where authentication is checked

| Layer                  | Check                                                              | Trust             |
| ---------------------- | ------------------------------------------------------------------ | ----------------- |
| `proxy.ts`             | Session cookie _present_ → otherwise redirect `/app/**` to sign-in | UX only           |
| `(app)/app/layout.tsx` | `requireUserForPage()`: session validated against the database     | **Authoritative** |
| API handlers           | `requireActor()`: session validated against the database, else 401 | **Authoritative** |
| Server actions         | `requireActor()` at the start of each action                       | **Authoritative** |

The proxy never makes authorization decisions. A forged cookie gets past the proxy and is rejected by the
server (covered by an e2e test).

## Authorization

- **Permissions, not roles,** are checked in code: `hasPermission(role, "workspace.create")`. The catalogue and
  role→permission policy live in `@adnova/permissions` and are pure and unit-tested.
- Roles: `OWNER` > `ADMIN` > `MANAGER` > `MEMBER`. `canManageMember` and `canRemoveMember` prevent acting on
  equal or higher roles, except that owners may manage other owners (see Member management). ADMIN lacks
  `organization.delete` and `billing.manage`.
- Each organization-scoped use case starts with
  `organizations.requireAccess(actor, organizationId, permission)`:
  - no active membership, or the organization is not active → **404 NOT_FOUND** (does not reveal that the
    tenant exists);
  - member without the permission → **403 FORBIDDEN**.

## Invitations

Members with `members.invite` (owners and admins) invite people by email
([ADR 0007](../decisions/0007-email-delivery-before-custom-domain.md)):

- **Roles:** an invitation never grants `OWNER`, and nobody invites at or above their own role, except owners
  inviting admins (`canInviteWithRole`). The same rule applies to re-issuing.
- **Tokens:** 256 random bits. Only the SHA-256 hash is stored. The raw link is returned once, to the inviter,
  with `Cache-Control: no-store`, and is never logged or emailed anywhere else.
- **Re-issue** replaces the hash and resets the expiry, so the previous link stops working immediately.
- **Accepting** requires a session and the token; the link expires after 7 days and works once. The signed-in
  user's email must match the invited address, and it must also be verified once `EMAIL_VERIFICATION_REQUIRED`
  is on. Invalid, used or replaced tokens get `404`, expired ones `409`, and a different email `403`.
- **Links** are built from the validated `APP_URL`, never from request headers. The token is in the URL
  fragment, which browsers never send to servers.
- Create and re-issue are rate-limited per user (30 per hour), accept to 10 attempts per 15 minutes, and all
  three are audited (`invitation.created`, `invitation.reissued`, `invitation.accepted`).

## Member management

Changing roles (`members.manage_roles`), removing members (`members.remove`) and leaving (any member) live in
`modules/organizations` (`member-service.ts`, rules in `domain/member-management.ts`):

- **Rank:** non-owners change or remove only members ranked below them, and assign only roles below their own.
  Owners may manage anyone, including other owners, and may assign `ADMIN`. `OWNER` is never assigned here
  (ownership transfer is not built). Members may lower, never raise, their own role, and leave instead of
  removing themselves.
- **At least one owner:** the last `ACTIVE` owner cannot be demoted, removed or leave.
- **Errors:** non-members **404**; missing permission and rank violations **403** (as for invitations);
  self-change and last-owner violations **409**.
- **Concurrency:** each change runs in one transaction that first locks the organization row
  (`SELECT … FOR UPDATE`), then re-reads the actor's and the target's memberships and the owner count. Changes in
  one organization therefore run one at a time, so two owners demoting each other, or leaving together, cannot
  leave zero owners. Tested in `tenant-isolation.int.test.ts`.
- **Immediate effect:** `requireAccess` reads the membership from the database on every request (no session
  cache), so a removed member loses access, and a demoted one their permissions, on their next request.
- **Removal** deletes the membership row (people can be invited again later); the audit events
  `member.role_changed` (from, to), `member.removed` and `member.left` keep the history.

## Tenant isolation

- `Organization` is the tenant. Every tenant-owned row has `organization_id`.
- Repositories take `organizationId` as a required argument and include it in **every** `where` clause,
  including lookups by primary key (`findFirst({ where: { id, organizationId } })`).
- Object-storage keys are prefixed `org/<organizationId>/…`. The future R2 adapter must check
  `isKeyOwnedByOrganization` before it signs any URL or reads any object.
- Integration tests prove isolation through the real database ([testing](../development/testing.md)).
- Planned hardening: composite foreign keys `(organization_id, workspace_id)` on future tables, and
  optionally PostgreSQL row-level security as defence in depth.

## Input and output

- Every external input is validated with Zod: bodies (`parseJsonBody`, with a content-type check and a 1 MB
  limit), query strings, route params (UUIDs), job payloads and env.
- Errors follow one envelope. Unexpected errors return a generic message, and details go only to logs and
  `reportError`.
- Redirect targets after sign-in pass through `safeRedirectPath`, which allows same-origin paths only
  (blocks open redirects).

## HTTP headers

Set on every response (`src/lib/security/headers.ts`, verified by unit and e2e tests):
`Content-Security-Policy`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`,
`Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy` (camera, microphone, geolocation
etc. disabled), `Cross-Origin-Opener-Policy: same-origin`, and `Strict-Transport-Security` in production.
The CSP still allows inline scripts; see [ADR 0005](../decisions/0005-content-security-policy.md).
`X-Powered-By` is disabled.

## Secrets

- Secrets live only in environment variables: locally in a git-ignored `.env`, when deployed in the
  platform's secret manager. Nothing secret is committed. `.env.example` holds placeholders only.
- `NEXT_PUBLIC_*` is public by definition, and a guard rejects secret-looking public names.
- **Logs:** pino redacts `password`, `token`, `secret`, `apiKey`, `authorization`, `cookie`,
  `accessToken`, `refreshToken` and similar keys, at the top level and one level deep. Env validation errors
  print names, never values.
- **CI:** no long-lived secrets are needed. The e2e job generates a throwaway `AUTH_SECRET` per run and masks
  it.

## Supply chain

- `pnpm install --frozen-lockfile` in CI, and pnpm's release-age policy delays brand-new versions.
- Only allow-listed packages may run install scripts (`allowBuilds` in `pnpm-workspace.yaml`).
- Every GitHub Action is pinned to a full commit SHA. Workflows default to `contents: read`.
- CodeQL (`security-extended`), Gitleaks over full history, `pnpm audit --audit-level high`,
  dependency review on PRs (fails on high severity and GPL/AGPL licences), and grouped Dependabot updates.
- Transitive vulnerabilities without an upstream fix are patched with documented `overrides` in
  `pnpm-workspace.yaml`. Each one is removed when upstream ships the fix.

## Known gaps (tracked)

- No email verification or password reset yet: there is no verified sending domain
  ([ADR 0007](../decisions/0007-email-delivery-before-custom-domain.md)). Until there is, an invitation's email
  binding does not prove that the acceptor owns the mailbox.
- The rate limiter for custom routes is in-memory, so it is per instance. It must move to Redis before running
  more than one instance.
- The audit trail is structured logs, not a tamper-evident table yet.
- No MFA yet.

See the [security checklist](checklist.md) for every change and before launch.
