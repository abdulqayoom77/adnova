import "server-only";

import { getLogger } from "./logger";

/**
 * Error-reporting boundary.
 *
 * Today unexpected errors are written to the structured log only. To enable Sentry,
 * install `@sentry/nextjs`, initialise it in `instrumentation.ts` when SENTRY_DSN is
 * set, and forward to `Sentry.captureException` here. Call sites stay unchanged.
 */
export interface ErrorContext {
  readonly requestId?: string;
  readonly route?: string;
  readonly [key: string]: unknown;
}

export function reportError(error: unknown, context: ErrorContext = {}): void {
  getLogger().error({ err: error, ...context }, "unexpected error");
}
