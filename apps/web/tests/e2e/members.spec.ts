import { expect, test, type Page } from "@playwright/test";

import { assignClientIp } from "./support/client-ip";
import { expectNoAxeViolations, expectNoHorizontalOverflow } from "./support/quality";

/*
 * Member management on /app/team: an owner changes a member's role and removes them. The
 * member joins through a copy-link invitation first. Needs a migrated PostgreSQL (always true in
 * CI's e2e job). The team page controls are also checked at a 375px phone width.
 */

const PASSWORD = "correct-horse-battery";

async function signUp(page: Page, name: string, email: string): Promise<void> {
  await page.getByLabel("Full name").fill(name);
  await page.getByLabel("Work email").fill(email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Create account" }).click();
}

test.describe("member management", () => {
  test("an owner changes a member's role and removes them", async ({ page, request }) => {
    const readiness = await request.get("/api/health");
    test.skip(
      readiness.status() !== 200,
      "Database is not reachable; skipping database-backed flow",
    );

    const suffix = Date.now().toString(36);
    const ownerEmail = `owner-m-${suffix}@example.test`;
    const memberEmail = `member-m-${suffix}@example.test`;

    // Owner: sign up, create an organization and invite a member.
    await assignClientIp(page);
    await page.goto("/sign-up");
    await signUp(page, "Mira Owner", ownerEmail);
    await expect(page).toHaveURL(/\/app$/);
    await page.getByLabel("Organization name").fill("Members Studio");
    await page.getByRole("button", { name: "Create" }).click();
    await expect(page.getByText("Owner · /members-studio")).toBeVisible();

    await page.goto("/app/team");
    await page.getByLabel("Email address").fill(memberEmail);
    await page.getByRole("button", { name: "Create invite link" }).click();
    const linkDialog = page.getByRole("dialog", { name: "Invitation link" });
    const inviteLink = await linkDialog.getByLabel("Invite link").inputValue();
    await linkDialog.getByRole("button", { name: "Done" }).click();
    await page.getByRole("button", { name: "Sign out" }).first().click();
    await expect(page).toHaveURL(/\/sign-in/);

    // Member: a different person, from their own address, joins with the link.
    await page.goto(inviteLink);
    await expect(page).toHaveURL(/\/invite$/);
    await page.getByRole("link", { name: "Create account" }).click();
    await assignClientIp(page);
    await signUp(page, "Max Member", memberEmail);
    await expect(page).toHaveURL(/\/invite$/);
    await page.getByRole("button", { name: "Accept invitation" }).click();
    await expect(page.getByRole("status")).toContainText("You joined Members Studio.");
    await page.getByRole("link", { name: "Go to the team" }).click();
    await page.getByRole("button", { name: "Sign out" }).first().click();
    await expect(page).toHaveURL(/\/sign-in/);

    // Owner again: change the member's role.
    await assignClientIp(page);
    await page.getByLabel("Work email").fill(ownerEmail);
    await page.getByLabel("Password").fill(PASSWORD);
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page).toHaveURL(/\/app$/);
    await page.goto("/app/team");
    await page.setViewportSize({ width: 375, height: 812 });

    const members = page.getByRole("region", { name: /^Members/ });
    const memberRow = members.getByRole("listitem").filter({ hasText: memberEmail });
    const roleSelect = memberRow.getByLabel("Role for Max Member");
    await expect(roleSelect).toHaveValue("MEMBER");
    await expectNoHorizontalOverflow(page);
    await expectNoAxeViolations(page);

    await roleSelect.selectOption("MANAGER");
    await expect(memberRow.getByRole("status")).toHaveText("Role updated.");
    await page.reload();
    await expect(memberRow.getByLabel("Role for Max Member")).toHaveValue("MANAGER");

    // The owner is the only owner: no controls on their own row, and they cannot leave.
    const ownerRow = members.getByRole("listitem").filter({ hasText: ownerEmail });
    await expect(ownerRow.getByRole("combobox")).toHaveCount(0);
    await expect(page.getByText("You are the only owner")).toBeVisible();

    // Remove the member, after confirming.
    await memberRow.getByRole("button", { name: "Remove Max Member" }).click();
    const confirm = page.getByRole("dialog", { name: "Remove Max Member?" });
    await expect(confirm).toBeVisible();
    await expectNoHorizontalOverflow(page);
    await expectNoAxeViolations(page);
    await confirm.getByRole("button", { name: "Remove member" }).click();
    await expect(confirm).toBeHidden();
    await expect(memberRow).toHaveCount(0);
    await expect(members.getByRole("heading")).toHaveText("Members (1)");
  });
});
