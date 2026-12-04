import "server-only";

import { assertNoSecretsInPublicEnv, loadWebServerEnv, type WebServerEnv } from "@adnova/config";

let cached: WebServerEnv | undefined;

/**
 * The only place the web server reads `process.env` for server configuration.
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
