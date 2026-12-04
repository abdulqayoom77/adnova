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
export { assertNoSecretsInPublicEnv, SENSITIVE_ENV_NAME } from "./public-guard";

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

const LOG_LEVELS = ["fatal", "error", "warn", "info", "debug", "trace"] as const;
const NODE_ENVS = ["development", "test", "production"] as const;

export interface LoggingEnv {
  readonly LOG_LEVEL: (typeof LOG_LEVELS)[number];
  readonly NODE_ENV: (typeof NODE_ENVS)[number];
}

/**
 * Lenient loader for logger settings. Never throws: invalid or missing values fall back
 * to defaults, so that configuration errors elsewhere can still be logged.
 */
export function loadLoggingEnv(source: EnvSource): LoggingEnv {
  const pick = <T extends string>(allowed: readonly T[], value: unknown, fallback: T): T =>
    allowed.find((candidate) => candidate === value) ?? fallback;
  return {
    LOG_LEVEL: pick(LOG_LEVELS, source.LOG_LEVEL, "info"),
    NODE_ENV: pick(NODE_ENVS, source.NODE_ENV, "development"),
  };
}
