import type { Instrumentation } from "next";

/**
 * Next.js instrumentation hooks.
 *
 * `onRequestError` receives errors thrown while rendering server components,
 * route handlers and server actions that were not handled elsewhere. They are
 * forwarded to the error-reporting boundary (structured logs today; Sentry once
 * SENTRY_DSN is configured — see src/lib/server/monitoring.ts).
 */
export const onRequestError: Instrumentation.onRequestError = async (error, request, context) => {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { reportError } = await import("@/lib/server/monitoring");
  reportError(error, {
    route: context.routePath,
    routeType: context.routeType,
    method: request.method,
    path: request.path,
  });
};
