import { test, type Page } from "@playwright/test";

let assigned = 0;

/**
 * Gives the simulated user on `page` its own client IP address, so each e2e user gets its own
 * bucket in Better Auth's rate limiter, as distinct users do in production.
 *
 * Better Auth allows 3 requests per 10 s per client IP on /sign-up and /sign-in (its default
 * special rule, unchanged here). It reads the client IP from a single-value `x-forwarded-for`
 * (its default header; on Vercel the platform sets it). `next start` fills that header from the
 * socket only when it is absent, so without this every test shares 127.0.0.1 and parallel
 * sign-ups exhaust one bucket (a 429 in CI, PR #8).
 *
 * The limits are not changed. Addresses come from 198.18.0.0/15 (RFC 2544 benchmarking, never
 * publicly routed) and are unique within a run: the worker index plus a per-worker counter.
 */
export async function assignClientIp(page: Page): Promise<void> {
  assigned += 1;
  const worker = test.info().workerIndex % 256;
  const ip = `198.18.${String(worker)}.${String(assigned % 256)}`;
  await page.setExtraHTTPHeaders({ "x-forwarded-for": ip });
}
