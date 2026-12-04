import { expect, test } from "@playwright/test";

test.describe("public site", () => {
  test("homepage loads with primary call to action", async ({ page }) => {
    const response = await page.goto("/");
    expect(response?.status()).toBe(200);
    await expect(page).toHaveTitle(/ADNOVA/);
    await expect(
      page.getByRole("heading", {
        level: 1,
        name: "Every creative. Every campaign. One workspace.",
      }),
    ).toBeVisible();
    await expect(page.getByRole("link", { name: /start free/i }).first()).toBeVisible();
  });

  test("responses carry security headers and a request id", async ({ request }) => {
    const response = await request.get("/");
    const headers = response.headers();
    expect(headers["content-security-policy"]).toContain("frame-ancestors 'none'");
    expect(headers["x-content-type-options"]).toBe("nosniff");
    expect(headers["x-request-id"]).toBeTruthy();
    expect(headers["x-powered-by"]).toBeUndefined();
  });

  test("unknown pages render the not-found page", async ({ page }) => {
    const response = await page.goto("/this-page-does-not-exist");
    expect(response?.status()).toBe(404);
    await expect(page.getByRole("heading", { name: "Page not found" })).toBeVisible();
  });
});

test.describe("authentication boundaries", () => {
  test("unauthenticated visitors are redirected from the app to sign-in", async ({ page }) => {
    await page.goto("/app");
    await expect(page).toHaveURL(/\/sign-in\?next=%2Fapp/);
    await expect(page.getByRole("heading", { name: "Welcome back" })).toBeVisible();
  });

  test("a forged session cookie does not grant access", async ({ page, context, baseURL }) => {
    await context.addCookies([
      { name: "adnova.session_token", value: "forged.value", url: baseURL ?? "http://localhost" },
    ]);
    await page.goto("/app");
    // The proxy lets the request through (cookie present); the server-side check rejects it.
    await expect(page).toHaveURL(/\/sign-in/);
  });

  test("protected APIs return 401 in the standard error envelope", async ({ request }) => {
    const response = await request.get("/api/v1/organizations");
    expect(response.status()).toBe(401);
    expect(await response.json()).toMatchObject({
      success: false,
      error: { code: "UNAUTHENTICATED" },
    });
  });
});

test.describe("health endpoints", () => {
  test("liveness responds", async ({ request }) => {
    const response = await request.get("/api/health/live");
    expect(response.status()).toBe(200);
    expect(await response.json()).toEqual({ status: "ok", service: "web" });
  });
});
