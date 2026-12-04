import { pino, type DestinationStream, type Logger, type LoggerOptions } from "pino";

export type { Logger } from "pino";

export type LogLevel = "fatal" | "error" | "warn" | "info" | "debug" | "trace";

/**
 * Field names whose values must never reach log storage.
 * Matched at the top level and one level deep (e.g. `req.headers.cookie` is listed explicitly).
 */
const SENSITIVE_KEYS = [
  "password",
  "passwordHash",
  "newPassword",
  "currentPassword",
  "token",
  "accessToken",
  "refreshToken",
  "idToken",
  "secret",
  "apiKey",
  "authorization",
  "cookie",
  "setCookie",
  "set-cookie",
  "connectionString",
  "databaseUrl",
] as const;

export const REDACT_PATHS: readonly string[] = [
  ...SENSITIVE_KEYS.map((key) => (key.includes("-") ? `["${key}"]` : key)),
  ...SENSITIVE_KEYS.map((key) => (key.includes("-") ? `*["${key}"]` : `*.${key}`)),
  "req.headers.authorization",
  "req.headers.cookie",
  'res.headers["set-cookie"]',
];

export interface CreateLoggerOptions {
  readonly service: string;
  readonly level?: LogLevel;
  readonly environment?: string;
  /** Override the output stream (used by tests). Defaults to stdout. */
  readonly destination?: DestinationStream;
}

export function createLogger(options: CreateLoggerOptions): Logger {
  const pinoOptions: LoggerOptions = {
    level: options.level ?? "info",
    base: {
      service: options.service,
      env: options.environment ?? "development",
    },
    redact: { paths: [...REDACT_PATHS], censor: "[REDACTED]" },
    timestamp: pino.stdTimeFunctions.isoTime,
    formatters: {
      level: (label) => ({ level: label }),
    },
    serializers: {
      err: pino.stdSerializers.err,
      error: pino.stdSerializers.err,
    },
  };

  return options.destination ? pino(pinoOptions, options.destination) : pino(pinoOptions);
}
