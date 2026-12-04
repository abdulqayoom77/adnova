import { parseEnv, type EnvSource } from "./parse";
import {
  publicEnvSchema,
  testEnvSchema,
  webServerEnvSchema,
  workerEnvSchema,
  type PublicEnv,
  type TestEnv,
  type WebServerEnv,
  type WorkerEnv,
} from "./schemas";

export { EnvValidationError, normalizeEnvSource, parseEnv, type EnvSource } from "./parse";
export * from "./schemas";
export { assertNoSecretsInPublicEnv } from "./public-guard";

/*
 * Loaders. Callers pass the source explicitly (usually `process.env`) so that
 * these functions stay pure and testable, and so `process.env` is read in exactly
 * one place per application.
 */

export function loadPublicEnv(source: EnvSource): PublicEnv {
  return parseEnv("public", publicEnvSchema, source);
}

export function loadWebServerEnv(source: EnvSource): WebServerEnv {
  return parseEnv("web server", webServerEnvSchema, source);
}

export function loadWorkerEnv(source: EnvSource): WorkerEnv {
  return parseEnv("worker", workerEnvSchema, source);
}

export function loadTestEnv(source: EnvSource): TestEnv {
  return parseEnv("test", testEnvSchema, source);
}
