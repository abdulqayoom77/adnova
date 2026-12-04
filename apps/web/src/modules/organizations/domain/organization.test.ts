import { describe, expect, it } from "vitest";

import { canPerform, slugifyOrganizationName, withSlugSuffix } from "./organization";

describe("slugifyOrganizationName", () => {
  it("produces URL-safe slugs", () => {
    expect(slugifyOrganizationName("Acme Studio")).toBe("acme-studio");
    expect(slugifyOrganizationName("  Café Crème — EU  ")).toBe("cafe-creme-eu");
    expect(slugifyOrganizationName("!!!")).toBe("");
  });

  it("caps slug length without trailing hyphens", () => {
    const slug = slugifyOrganizationName(`${"a".repeat(47)} b`);
    expect(slug.length).toBeLessThanOrEqual(48);
    expect(slug.endsWith("-")).toBe(false);
  });
});

describe("withSlugSuffix", () => {
  it("keeps suffixed slugs within the limit", () => {
    expect(withSlugSuffix("acme", "x1y2")).toBe("acme-x1y2");
    expect(withSlugSuffix("a".repeat(48), "x1y2")).toHaveLength(48);
  });
});

describe("canPerform", () => {
  it("delegates to the permission policy", () => {
    const access = { organizationId: "o", userId: "u", role: "MEMBER" as const };
    expect(canPerform(access, "campaign.read")).toBe(true);
    expect(canPerform(access, "members.invite")).toBe(false);
  });
});
