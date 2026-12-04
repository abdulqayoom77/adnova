import type { z } from "zod";

export type EnvSource = Readonly<Record<string, string | undefined>>;

/**
 * Raised when environment variables are missing or malformed.
 * The message lists variable *names* and problems only — never values,
 * because values are frequently secrets.
 */
export class EnvValidationError extends Error {
  readonly issues: readonly string[];

  constructor(scope: string, issues: readonly string[]) {
    super(
      [
        `Invalid ${scope} environment configuration:`,
        ...issues.map((issue) => `  - ${issue}`),
        "See .env.example and docs/development/environment.md for the expected variables.",
      ].join("\n"),
    );
    this.name = "EnvValidationError";
    this.issues = issues;
  }
}

/** Treat empty strings as "not set" so blank placeholders in .env files behave like absent values. */
export function normalizeEnvSource(source: EnvSource): Record<string, string | undefined> {
  const normalized: Record<string, string | undefined> = {};
  for (const [key, value] of Object.entries(source)) {
    normalized[key] = value === undefined || value.trim() === "" ? undefined : value;
  }
  return normalized;
}

export function parseEnv<TSchema extends z.ZodType>(
  scope: string,
  schema: TSchema,
  source: EnvSource,
): z.output<TSchema> {
  const result = schema.safeParse(normalizeEnvSource(source));
  if (!result.success) {
    const issues = result.error.issues.map((issue) => {
      const key = issue.path.length > 0 ? issue.path.join(".") : "(root)";
      return `${key}: ${issue.message}`;
    });
    throw new EnvValidationError(scope, issues);
  }
  return result.data;
}
