import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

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

  test("the signed-in app fits a phone screen and passes axe", async ({ page, request }) => {
    const readiness = await request.get("/api/health");
    test.skip(
      readiness.status() !== 200,
      "Database is not reachable; skipping database-backed flow",
    );

    await page.goto("/sign-up");
    await page.getByLabel("Full name").fill("Robin Example");
    await page.getByLabel("Work email").fill(`a11y-${Date.now().toString(36)}@example.test`);
    await page.getByLabel("Password").fill("correct-horse-battery");
    await page.getByRole("button", { name: "Create account" }).click();
    await expect(page).toHaveURL(/\/app$/);

    await expectNoHorizontalOverflow(page);
    await expectNoAxeViolations(page);
  });
});
