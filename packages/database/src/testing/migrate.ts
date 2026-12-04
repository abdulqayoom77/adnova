import { execFileSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { loadTestEnv } from "@adnova/config";

const packageRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

/**
 * Applies all committed migrations to the test database (idempotent).
 * Intended for Vitest `globalSetup` in integration test suites.
 */
export function applyMigrationsToTestDatabase(): void {
  const { TEST_DATABASE_URL } = loadTestEnv(process.env);
  const command = process.platform === "win32" ? "pnpm.cmd" : "pnpm";
  execFileSync(command, ["exec", "prisma", "migrate", "deploy"], {
    cwd: packageRoot,
    env: { ...process.env, DATABASE_URL: TEST_DATABASE_URL },
    stdio: "inherit",
    shell: process.platform === "win32",
  });
}
