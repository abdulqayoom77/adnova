import path from "node:path";
import { fileURLToPath } from "node:url";

import { config as loadDotenv } from "dotenv";
import { defineConfig, type ViteUserConfig } from "vitest/config";

const repositoryRoot = path.dirname(fileURLToPath(import.meta.url));

/**
 * Shared Vitest conventions for every workspace package.
 *
 *  - `*.test.ts(x)`      → unit tests (no network, no database).
 *  - `*.int.test.ts`     → integration tests (real PostgreSQL via TEST_DATABASE_URL).
 *
 * Packages call one of these factories from their own vitest config so the
 * split between fast unit tests and slower integration tests is identical everywhere.
 */
const ignored = ["**/node_modules/**", "**/dist/**", "**/.next/**", "**/generated/**"];

export function unitTestConfig(overrides: ViteUserConfig["test"] = {}): ViteUserConfig {
  return defineConfig({
    test: {
      include: ["src/**/*.test.{ts,tsx}", "tests/unit/**/*.test.{ts,tsx}"],
      exclude: [...ignored, "**/*.int.test.{ts,tsx}"],
      environment: "node",
      reporters: process.env.CI ? ["default", "junit"] : ["default"],
      outputFile: { junit: "reports/unit-junit.xml" },
      restoreMocks: true,
      ...overrides,
    },
  });
}

export function integrationTestConfig(overrides: ViteUserConfig["test"] = {}): ViteUserConfig {
  // Local runs read TEST_DATABASE_URL from the root .env; CI sets it directly.
  // Existing environment variables always win over the file.
  loadDotenv({ path: path.join(repositoryRoot, ".env"), quiet: true });

  return defineConfig({
    test: {
      include: ["src/**/*.int.test.{ts,tsx}", "tests/integration/**/*.int.test.{ts,tsx}"],
      exclude: ignored,
      environment: "node",
      // Integration tests share one database; run files sequentially to keep data isolated.
      fileParallelism: false,
      testTimeout: 30_000,
      hookTimeout: 60_000,
      reporters: process.env.CI ? ["default", "junit"] : ["default"],
      outputFile: { junit: "reports/integration-junit.xml" },
      ...overrides,
    },
  });
}
