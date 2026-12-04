# Security checklist

## Every pull request

- [ ] New tenant-owned data has `organization_id` and an index, and every query filters by it.
- [ ] New use cases call `requireAccess` with the narrowest fitting permission.
- [ ] An integration test shows that another tenant cannot read or modify the new data.
- [ ] All external input is parsed with Zod. No `as` casts on request data.
- [ ] No secrets, tokens or personal data in code, fixtures, logs or error messages.
- [ ] No new `NEXT_PUBLIC_` variable carries anything sensitive.
- [ ] New dependencies are justified, maintained and licence-compatible.
- [ ] Redirects and URLs built from user input are validated.
- [ ] File uploads (when added) validate type and size server-side and use tenant-prefixed keys.

## Before public launch

- [ ] Email verification enforced; password reset implemented (email provider chosen).
- [ ] `AUTH_SECRET`, database and storage credentials generated per environment and stored in a secret manager.
- [ ] Production database: TLS (`sslmode=require`), least-privilege app role, automated backups and a tested restore.
- [ ] Redis: TLS (`rediss://`), auth, `noeviction` policy.
- [ ] The rate limiter for custom routes moves to Redis.
- [ ] Sentry (or an equivalent) connected; alerts on error spikes and on failed health checks.
- [ ] Nonce-based CSP evaluated ([ADR 0005](../decisions/0005-content-security-policy.md)).
- [ ] Persistent audit log table for security-relevant events.
- [ ] Branch protection and required checks enabled ([branch protection](../ci-cd/branch-protection.md)).
- [ ] GitHub secret scanning with push protection, Dependabot alerts, private vulnerability reporting enabled.
- [ ] Dependency audit clean, with no unresolved high or critical advisories.
- [ ] Privacy policy, terms and data-deletion flow in place (GDPR-style requests).
- [ ] External penetration test or focused review of auth and tenant isolation.

## Incident basics

1. Rotate any exposed credential first, then investigate.
2. `AUTH_SECRET` rotation invalidates all sessions; that is expected.
3. Preserve logs and keep a timeline.
4. Notify affected customers as legally required.
