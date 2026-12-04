import "server-only";

import type { Logger } from "@adnova/logger";
import { isAppError } from "@adnova/shared";

import { getLogger } from "@/lib/server/logger";
import { reportError } from "@/lib/server/monitoring";

import { REQUEST_ID_HEADER, resolveRequestId } from "./request-id";
import { fail, internalError } from "./response";

export interface RouteArgs<TContext> {
  readonly request: Request;
  readonly context: TContext;
  readonly requestId: string;
  readonly logger: Logger;
}

/**
 * Wraps an App Router route handler with the cross-cutting API conventions:
 * request correlation id, structured request logging, and translation of thrown
 * errors into the standard error envelope.
 *
 * Handlers stay thin: parse input → call a module's use case → return `ok(...)`.
 * Expected failures are thrown as `AppError`s; anything else becomes a generic 500
 * whose details only reach the logs, never the client.
 */
export function apiRoute<TContext>(
  handler: (args: RouteArgs<TContext>) => Promise<Response>,
): (request: Request, context: TContext) => Promise<Response> {
  return async (request, context) => {
    const requestId = resolveRequestId(request.headers);
    const logger = getLogger().child({ requestId });
    const started = performance.now();
    const { pathname } = new URL(request.url);

    let response: Response;
    try {
      response = await handler({ request, context, requestId, logger });
    } catch (error) {
      if (isAppError(error)) {
        response = fail(error.code, error.message, { details: error.details, requestId });
      } else {
        reportError(error, { requestId, route: pathname, method: request.method });
        response = internalError(requestId);
      }
    }

    response.headers.set(REQUEST_ID_HEADER, requestId);
    logger.info(
      {
        method: request.method,
        path: pathname,
        status: response.status,
        durationMs: Math.round(performance.now() - started),
      },
      "api request",
    );
    return response;
  };
}
