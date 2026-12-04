import "server-only";

import {
  assertNoSecretsInPublicEnv,
  loadLoggingEnv,
  loadWebServerEnv,
  type LoggingEnv,
  type WebServerEnv,
} from "@adnova/config";

let cached: WebServerEnv | undefined;

/**
 * The only place the web server reads `process.env` for server configuration
 * (enforced by `pnpm check:architecture`).
 * Validated lazily on first use so that `next build` does not require runtime secrets,
 * and memoized so validation runs once per process.
 */
export function getServerEnv(): WebServerEnv {
  if (cached === undefined) {
    assertNoSecretsInPublicEnv(process.env);
    cached = loadWebServerEnv(process.env);
  }
  return cached;
}

/** Logger settings; never throws, so configuration errors can still be logged. */
export function getLoggingEnv(): LoggingEnv {
  return loadLoggingEnv(process.env);
}
