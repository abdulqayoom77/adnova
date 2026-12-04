# 0004: Authentication with Better Auth

- **Status:** Accepted
- **Date:** 2026-12-04

## Context

ADNOVA needs email + password authentication now, and later OAuth providers, email verification, password
reset and possibly MFA. User data must stay in our own database (multi-tenant joins, data ownership, no
per-user pricing from an identity vendor).

## Decision

Use **Better Auth**, configured in one place (`apps/web/src/modules/auth/infrastructure/better-auth.ts`):

- Prisma adapter. The `user`, `session`, `account` and `verification` tables live in our schema with our
  conventions. `generateId: false` lets Prisma generate the UUIDv7 ids.
- Database sessions in an HttpOnly cookie with prefix `adnova`, `SameSite=Lax`, and `Secure` in production.
  Expiry is 7 days with daily refresh.
- Email + password (10–128 characters), and Better Auth's built-in rate limiting on auth endpoints.
- The `nextCookies` plugin, so server actions can set cookies.
- Server-side checks use `getCurrentUser` / `requireActor` / `requireUserForPage`, which validate the session
  against the database. The proxy's cookie check exists only for redirects.
- **Email verification is disabled** until a transactional email provider is chosen. Enabling it is a
  configuration change plus email templates. It is required before public launch.
- **No development bypass**, and no fake users.

## Consequences

- No vendor lock-in or per-MAU cost. Auth data joins directly with tenancy data.
- We own the security of the configuration: secret rotation, cookie settings, upgrades. Dependabot and the
  security workflow keep the library current.
- Organization membership is our own model (`Membership`), not Better Auth's organization plugin. ADNOVA's
  roles, permissions and workspace model are product-specific.

## Alternatives considered

- **Auth.js (NextAuth):** weaker support for credentials flows, and its maintenance direction has moved toward
  Better Auth.
- **Clerk / Auth0 / Supabase Auth:** fast to adopt, but user data lives outside our database, cost is per MAU,
  and multi-tenant joins become harder.
- **A custom implementation:** an unjustified security risk.
