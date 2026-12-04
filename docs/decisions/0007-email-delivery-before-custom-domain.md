# 0007: Email delivery before a custom domain

- **Status:** Accepted
- **Date:** 2026-12-04

## Context

ADNOVA is deployed on the free `*.vercel.app` domain and has no custom domain yet. Transactional email providers
(Resend, Postmark, SES) send to arbitrary recipients only from a domain whose DNS records (SPF, DKIM) we control.
We cannot add those records to `vercel.app`, so until we own a domain, **no provider can deliver email to real
users**.

Teams still need to invite colleagues now. Email verification and password reset are blocked on the same
problem (see the security known gaps).

## Decision

**An email port with three adapters, chosen by configuration.**

- `EmailSender` (`packages/shared/src/email.ts`) is the port application services use. `send()` never throws
  for delivery problems: it returns `sent`, `disabled` or `failed`.
- The adapters live in `apps/web/src/lib/server/email/`. Only the composition root
  (`lib/server/services.ts`) selects one, from the validated `EMAIL_PROVIDER`:
  - `disabled` (default): nothing is sent. This is production's mode until a domain is verified.
  - `dev-outbox`: writes each rendered email as `.json` and `.html` to a git-ignored `.dev-outbox/` folder for
    local testing. **Env validation refuses it when `NODE_ENV=production`**, so a deployment can never write
    emails (and the invite links in them) to disk.
  - `resend`: Resend's HTTP API through `fetch` (no SDK dependency). It requires `RESEND_API_KEY` and
    `EMAIL_FROM`, and validation fails if either is missing.
- Adapters never log the recipient, subject, body or provider response. They log the message tag and the
  outcome only, because bodies carry invitation links.

**Invitations are delivered by copy link, always; email is an optional extra.**

- Creating or re-issuing an invitation returns the raw invite URL in the API response, to the inviter only,
  once (`Cache-Control: no-store`). The database stores only the SHA-256 hash of the 256-bit token, so the link
  can never be fetched again. A lost link is replaced with **Re-issue link**, which writes a new hash and resets
  the expiry. The old link stops working at that moment.
- Links expire after 7 days, are single use (a conditional `PENDING → ACCEPTED` update inside the transaction
  that creates the membership), and are bound to the invited email: the signed-in user's email must match.
- Links are built from the validated `APP_URL`, never from request headers (which a client controls). The token
  is in the **fragment**: `https://<app>/invite#token=…`. Browsers never send fragments to servers, so the token
  stays out of request logs, proxies and `Referer` headers. The `/invite` page reads it in the browser, removes
  it from the address bar, keeps it in `sessionStorage` through sign-in or sign-up, and posts it in a JSON
  body to `POST /api/v1/invitations/accept`.
- If an email adapter is configured, the invitation is also emailed. A failed send does not fail the request:
  the inviter still has the link, and the dialog says the email could not be sent.
- Email is sent inline in the request, with a 10 s timeout, rather than through the worker. A queued job would
  put the raw token in Redis, and the payload would outlive the request.
- Accepting requires a **verified** email only when `EMAIL_VERIFICATION_REQUIRED` (auth module) is on. That one
  constant also drives Better Auth's `requireEmailVerification`, so the two switch together. It is off today,
  because verification emails cannot be delivered.

## Consequences

- Invitations work today on `*.vercel.app` with no provider and no secrets.
- The inviter is the delivery channel. Whoever holds the link before it is used can use it, but only by signing
  in as the invited address. **Until email verification is enforced, the email binding does not prove the
  acceptor owns that mailbox:** someone could register an unclaimed address and use a leaked link. Links are
  short-lived and single use, and every invitation and acceptance is audited, which limits this.
- No email is sent in production for now: no verification, no password reset, no notifications.
- Sending inline adds provider latency to the create and re-issue requests once Resend is on. The timeout bounds
  it.

### When a domain is verified

1. Buy the domain and point the app at it (update `APP_URL` and `NEXT_PUBLIC_APP_URL`).
2. Verify the sending domain (or a subdomain such as `mail.`) in Resend with SPF and DKIM, and add DMARC.
3. Set `EMAIL_PROVIDER=resend`, `RESEND_API_KEY` and `EMAIL_FROM` in the platform's secret manager. Invitation
   emails start immediately; copy link keeps working alongside them.
4. Build verification emails and password reset with Better Auth's `sendVerificationEmail` and
   `sendResetPassword`, using the same `EmailSender`. Then set `EMAIL_VERIFICATION_REQUIRED = true`, which also
   makes accepting an invitation require a verified address. Decide how existing unverified users verify.
5. Revisit inline sending: if volume or latency grows, move sending to a worker job whose payload holds the
   invitation id (not the token), and issue the token in the job.

## Alternatives considered

- **Wait for a domain before building invitations.** It blocks team onboarding, the core multi-user flow, on a
  purchase with no deadline.
- **Show pending invitations' links again later (store the raw token, or encrypt it).** It turns the database
  and any read access to the team page into a source of working invite links. Hashing plus re-issue gives the
  same usability with nothing recoverable at rest.
- **Token in the path or query string (`/invite/<token>`).** It is simpler, but the token would land in access
  logs, analytics, the `next=` parameter of the sign-in redirect, and `Referer` headers.
- **Resend's sandbox sender (`onboarding@resend.dev`).** It delivers only to the account owner's own address,
  so it cannot reach invitees.
- **Send through the worker queue now.** It puts raw tokens in Redis, and it is not needed while the volume is
  low and nothing is sent in production.
