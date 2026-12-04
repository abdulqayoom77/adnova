import "server-only";

import { createLogger, type Logger } from "@adnova/logger";

import { getLoggingEnv } from "./env";

let cached: Logger | undefined;

/**
 * Root logger for the web server. Uses the lenient logging settings rather than full
 * environment validation, so that configuration errors themselves can still be logged.
 */
export function getLogger(): Logger {
  if (cached === undefined) {
    const env = getLoggingEnv();
    cached = createLogger({ service: "web", level: env.LOG_LEVEL, environment: env.NODE_ENV });
  }
  return cached;
}
