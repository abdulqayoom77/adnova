import { expect, test } from "@playwright/test";

import { assignClientIp } from "./support/client-ip";

/*
 * Full sign-up → organization → sign-out flow. Requires the web server to be
 * connected to a migrated PostgreSQL database (always true in CI's e2e job).
 */

test.describe("account lifecycle", () => {
  test("a visitor can sign up, create an organization and sign out", async ({ page, request }) => {
    const readiness = await request.get("/api/health");
    test.skip(
      readiness.status() !== 200,
      "Database is not reachable; skipping database-backed flow",
    );

    const email = `e2e-${Date.now().toString(36)}@example.test`;

    await assignClientIp(page);
    await page.goto("/sign-up");
    await page.getByLabel("Full name").fill("Avery Example");
    await page.getByLabel("Work email").fill(email);
    await page.getByLabel("Password").fill("correct-horse-battery");
    await page.getByRole("button", { name: "Create account" }).click();

    await expect(page).toHaveURL(/\/app$/);
    await expect(page.getByRole("heading", { name: "Welcome, Avery" })).toBeVisible();

    await page.getByLabel("Organization name").fill("Example Creative");
    await page.getByRole("button", { name: "Create" }).click();
    await expect(page.getByText("Example Creative")).toBeVisible();
    await expect(page.getByText("Owner · /example-creative")).toBeVisible();

    await page.getByRole("button", { name: "Sign out" }).first().click();
    await expect(page).toHaveURL(/\/sign-in/);

    await page.goto("/app");
    await expect(page).toHaveURL(/\/sign-in/);
  });

  test("sign-in rejects a wrong password without revealing which field was wrong", async ({
    page,
    request,
  }) => {
    const readiness = await request.get("/api/health");
    test.skip(
      readiness.status() !== 200,
      "Database is not reachable; skipping database-backed flow",
    );

    await assignClientIp(page);
    await page.goto("/sign-in");
    await page.getByLabel("Work email").fill("nobody@example.test");
    await page.getByLabel("Password").fill("definitely-wrong-password");
    await page.getByRole("button", { name: "Sign in" }).click();
    // Scope to the form: Next.js renders its own (empty) role="alert" route announcer.
    await expect(page.locator("form").getByRole("alert")).toContainText(
      /invalid email or password/i,
    );
  });
});
