import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

import { assignClientIp } from "./support/client-ip";

/*
 * Rendered-page quality gates: WCAG 2.1 A/AA (axe) in both themes, and no horizontal
 * overflow at a 375px phone width. ESLint (jsx-a11y) covers markup; this covers what only a
 * browser can see: contrast, landmarks, accessible names after rendering, and layout.
 */

const PUBLIC_PAGES = [
  { name: "home", path: "/" },
  { name: "sign-in", path: "/sign-in" },
  { name: "sign-up", path: "/sign-up" },
  { name: "not-found", path: "/this-page-does-not-exist" },
  { name: "invite", path: "/invite" },
] as const;

const WCAG_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"];

async function expectNoAxeViolations(page: Page): Promise<void> {
  const results = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();
  const summary = results.violations.map(
    (violation) =>
      `${violation.id} (${violation.impact ?? "unknown"}): ${violation.help} → ` +
      violation.nodes.map((node) => node.target.join(" ")).join(", "),
  );
  expect(summary, "axe WCAG 2.1 AA violations").toEqual([]);
}

async function expectNoHorizontalOverflow(page: Page): Promise<void> {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow, "page scrolls horizontally").toBeLessThanOrEqual(0);
}

for (const colorScheme of ["light", "dark"] as const) {
  test.describe(`accessibility (${colorScheme} theme)`, () => {
    test.use({ colorScheme });

    for (const { name, path } of PUBLIC_PAGES) {
      test(`${name} has no WCAG 2.1 AA violations`, async ({ page }) => {
        await page.goto(path);
        await expectNoAxeViolations(page);
      });
    }
  });
}

test.describe("responsive layout (375px)", () => {
  test.use({ viewport: { width: 375, height: 812 } });

  for (const { name, path } of PUBLIC_PAGES) {
    test(`${name} fits a phone screen`, async ({ page }) => {
      await page.goto(path);
      await expectNoHorizontalOverflow(page);
    });
  }

  // One sign-up covers every signed-in page, to keep the suite fast.
  test("the signed-in app fits a phone screen and passes axe", async ({ page, request }) => {
    const readiness = await request.get("/api/health");
    test.skip(
      readiness.status() !== 200,
      "Database is not reachable; skipping database-backed flow",
    );

    const suffix = Date.now().toString(36);
    await assignClientIp(page);
    await page.goto("/sign-up");
    await page.getByLabel("Full name").fill("Robin Example");
    await page.getByLabel("Work email").fill(`a11y-${suffix}@example.test`);
    await page.getByLabel("Password").fill("correct-horse-battery");
    await page.getByRole("button", { name: "Create account" }).click();
    await expect(page).toHaveURL(/\/app$/);

    await expectNoHorizontalOverflow(page);
    await expectNoAxeViolations(page);

    // Team page, and the invite link dialog open on top of it.
    await page.getByLabel("Organization name").fill("A11y Studio");
    await page.getByRole("button", { name: "Create" }).click();
    await expect(page.getByText("Owner · /a11y-studio")).toBeVisible();
    await page.goto("/app/team");
    await expectNoHorizontalOverflow(page);
    await expectNoAxeViolations(page);

    await page.getByLabel("Email address").fill(`invitee-a11y-${suffix}@example.test`);
    await page.getByRole("button", { name: "Create invite link" }).click();
    await expect(page.getByRole("dialog", { name: "Invitation link" })).toBeVisible();
    await expectNoHorizontalOverflow(page);
    await expectNoAxeViolations(page);
  });
});
