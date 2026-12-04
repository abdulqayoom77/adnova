import { defineConfig, devices } from "@playwright/test";

/**
 * End-to-end tests run against a real Next.js server.
 *  - CI: `next start` on a production build (built by the workflow beforehand).
 *  - Local: reuses a running `pnpm dev` server, or starts one.
 */
const port = 3000;
const baseURL = `http://localhost:${String(port)}`;
const isCI = process.env.CI === "true";

export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: true,
  forbidOnly: isCI,
  retries: isCI ? 1 : 0,
  ...(isCI ? { workers: 2 } : {}),
  timeout: 30_000,
  reporter: isCI
    ? [["list"], ["html", { open: "never" }], ["junit", { outputFile: "reports/e2e-junit.xml" }]]
    : [["list"]],
  use: {
    baseURL,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command: isCI ? "pnpm start" : "pnpm dev",
    url: `${baseURL}/api/health/live`,
    reuseExistingServer: !isCI,
    timeout: 120_000,
    stdout: "pipe",
    stderr: "pipe",
  },
});
