import "server-only";

import { createLogger, type Logger, type LogLevel } from "@adnova/logger";

const LEVELS: readonly LogLevel[] = ["fatal", "error", "warn", "info", "debug", "trace"];

let cached: Logger | undefined;

/**
 * Root logger for the web server. Deliberately independent of full environment
 * validation so that configuration errors themselves can still be logged.
 */
export function getLogger(): Logger {
  if (cached === undefined) {
    const requested = process.env.LOG_LEVEL;
    const level = LEVELS.find((candidate) => candidate === requested) ?? "info";
    cached = createLogger({
      service: "web",
      level,
      environment: process.env.NODE_ENV,
    });
  }
  return cached;
}
