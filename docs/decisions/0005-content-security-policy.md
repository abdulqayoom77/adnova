# 0005: Content Security Policy baseline

- **Status:** Accepted
- **Date:** 2026-12-04

## Context

A strict nonce-based CSP (`script-src 'nonce-…' 'strict-dynamic'`) is the strongest XSS mitigation. In
Next.js it requires every page to be dynamically rendered, because the nonce changes per request. That gives
up static rendering and CDN caching for marketing and auth pages, and it adds per-request cost.

## Decision

Ship an **enforced baseline CSP** now (`apps/web/src/lib/security/headers.ts`):

- `default-src 'self'`; `object-src 'none'`; `base-uri 'self'`; `form-action 'self'`; `frame-ancestors 'none'`.
- `script-src 'self' 'unsafe-inline'`, plus `'unsafe-eval'` **in development only** (React Refresh).
- `connect-src 'self'` (plus WebSocket in development for HMR); no third-party origins.
- `upgrade-insecure-requests` and HSTS (2 years, preload) in production.

These headers are unit-tested, and an e2e test verifies them on real responses.

## Consequences

- Third-party scripts, plugins, framing, foreign form posts and data exfiltration to foreign origins are
  blocked.
- **Inline-script injection is not blocked** by CSP. XSS defence for now relies on React's escaping, on
  never using `dangerouslySetInnerHTML` with user content, and on validating input.
- Adding an analytics or monitoring provider means adding its origin to `script-src` / `connect-src` here.

## Revisit

Before public launch, evaluate nonce-based CSP for the authenticated `/app` area. It is already rendered
dynamically, so the cost there is small. Static marketing pages can then use hashes or keep the baseline.
Deploy changes in `Content-Security-Policy-Report-Only` mode with a report endpoint first.

## Alternatives considered

- **Nonce-based CSP everywhere now:** loses static rendering before there is traffic to justify the trade-off.
- **No CSP:** leaves cheap, valuable protections on the table.
