import type { EnvSource } from "./parse";

/** Variable names that look like secrets. Shared with the architecture checker. */
export const SENSITIVE_ENV_NAME =
  /(SECRET|PASSWORD|PRIVATE|TOKEN|ACCESS_KEY|API_KEY|DSN_AUTH|CREDENTIAL)/i;

/**
 * Next.js inlines every `NEXT_PUBLIC_*` variable into browser bundles.
 * Fail fast if a variable that looks like a secret was given that prefix by mistake.
 */
export function assertNoSecretsInPublicEnv(source: EnvSource): void {
  const offenders = Object.keys(source).filter(
    (key) => key.startsWith("NEXT_PUBLIC_") && SENSITIVE_ENV_NAME.test(key),
  );
  if (offenders.length > 0) {
    throw new Error(
      `Refusing to start: these NEXT_PUBLIC_ variables look like secrets and would be sent to browsers: ${offenders.join(", ")}`,
    );
  }
}
