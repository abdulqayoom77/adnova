import { expect, test, type Page } from "@playwright/test";

import { assignClientIp } from "./support/client-ip";

/*
 * Copy-link invitations (ADR 0007): the inviter gets a one-time link in a dialog, pending
 * invitations offer "Re-issue link" (never the old link), and the invitee accepts after signing
 * up with the invited email. The database-backed flow needs a migrated PostgreSQL (always true
 * in CI's e2e job).
 */

const ORG_ID = "0192f5b4-6c1a-7d3e-9a2b-1c2d3e4f5a6b";
const INVITATION_ID = "0192f5b4-6c1a-7d3e-9a2b-000000000001";

test.describe("invitation API without a session", () => {
  const endpoints = [
    `/api/v1/organizations/${ORG_ID}/invitations`,
    `/api/v1/organizations/${ORG_ID}/invitations/${INVITATION_ID}/reissue`,
    "/api/v1/invitations/accept",
  ];

  for (const path of endpoints) {
    test(`POST ${path} returns 401 in the error envelope`, async ({ request }) => {
      const response = await request.post(path, { data: {} });
      expect(response.status()).toBe(401);
      expect(await response.json()).toMatchObject({
        success: false,
        error: { code: "UNAUTHENTICATED" },
      });
    });
  }
});

async function signUp(page: Page, name: string, email: string): Promise<void> {
  await page.getByLabel("Full name").fill(name);
  await page.getByLabel("Work email").fill(email);
  await page.getByLabel("Password").fill("correct-horse-battery");
  await page.getByRole("button", { name: "Create account" }).click();
}

test.describe("copy-link invitations", () => {
  test("an owner invites by link, re-issues it, and the invitee joins", async ({
    page,
    context,
    request,
  }) => {
    const readiness = await request.get("/api/health");
    test.skip(
      readiness.status() !== 200,
      "Database is not reachable; skipping database-backed flow",
    );
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);

    const suffix = Date.now().toString(36);
    const inviteeEmail = `invitee-${suffix}@example.test`;

    // Owner: sign up, create an organization, open the team page.
    await assignClientIp(page);
    await page.goto("/sign-up");
    await signUp(page, "Olivia Owner", `owner-${suffix}@example.test`);
    await expect(page).toHaveURL(/\/app$/);
    await page.getByLabel("Organization name").fill("Invite Test Studio");
    await page.getByRole("button", { name: "Create" }).click();
    await expect(page.getByText("Owner · /invite-test-studio")).toBeVisible();

    await page.goto("/app/team");
    await expect(page.getByRole("heading", { name: "Team", exact: true })).toBeVisible();

    // Create an invitation: the dialog shows the link once, with its expiry.
    await page.getByLabel("Email address").fill(inviteeEmail);
    await page.getByLabel("Role").selectOption("MANAGER");
    await page.getByRole("button", { name: "Create invite link" }).click();

    const dialog = page.getByRole("dialog", { name: "Invitation link" });
    await expect(dialog).toBeVisible();
    await expect(dialog).toContainText("This link is shown only once.");
    await expect(dialog).toContainText("expires on");
    const firstLink = await dialog.getByLabel("Invite link").inputValue();
    expect(firstLink).toMatch(/\/invite#token=[A-Za-z0-9_-]{43}$/);

    await dialog.getByRole("button", { name: "Copy" }).click();
    await expect(dialog.getByRole("status")).toHaveText("Link copied to the clipboard.");
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(firstLink);
    await dialog.getByRole("button", { name: "Done" }).click();
    await expect(dialog).toBeHidden();

    // The pending invitation offers a re-issue, never the old link.
    const reissue = page.getByRole("button", { name: `Re-issue link for ${inviteeEmail}` });
    await expect(reissue).toBeVisible();
    await expect(page.getByText(firstLink)).toHaveCount(0);
    await reissue.click();
    await expect(dialog).toBeVisible();
    const secondLink = await dialog.getByLabel("Invite link").inputValue();
    expect(secondLink).not.toBe(firstLink);
    await dialog.getByRole("button", { name: "Done" }).click();

    await page.getByRole("button", { name: "Sign out" }).first().click();
    await expect(page).toHaveURL(/\/sign-in/);

    // The first link no longer works; the invitee joins with the re-issued one.
    await page.goto(secondLink);
    await expect(page).toHaveURL(/\/invite$/); // the token is removed from the address bar
    await page.getByRole("link", { name: "Create account" }).click();
    await expect(page).toHaveURL(/\/sign-up\?next=%2Finvite/);
    // The invitee is a different person, so they sign up from their own address.
    await assignClientIp(page);
    await signUp(page, "Ivan Invitee", inviteeEmail);
    await expect(page).toHaveURL(/\/invite$/);

    await page.getByRole("button", { name: "Accept invitation" }).click();
    await expect(page.getByRole("status")).toContainText("You joined Invite Test Studio.");
    await page.getByRole("link", { name: "Go to the team" }).click();
    // Scoped to the members list: the sidebar also shows the signed-in user's email.
    const members = page.getByRole("region", { name: /^Members/ });
    const inviteeRow = members.getByRole("listitem").filter({ hasText: inviteeEmail });
    await expect(inviteeRow).toBeVisible();
    await expect(inviteeRow).toContainText("Manager");

    // The link is single use.
    await page.goto(secondLink);
    await page.getByRole("button", { name: "Accept invitation" }).click();
    await expect(page.locator("main").getByRole("alert")).toContainText(
      "invalid, has already been used",
    );

    // And the replaced first link was invalidated by the re-issue. (Leave /invite first: a
    // fragment-only change would not reload the page.)
    await page.goto("/app");
    await page.goto(firstLink);
    await page.getByRole("button", { name: "Accept invitation" }).click();
    await expect(page.locator("main").getByRole("alert")).toContainText(
      "invalid, has already been used",
    );
  });
});
