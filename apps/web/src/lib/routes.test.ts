import { describe, expect, it } from "vitest";

import { isProtectedPage, safeRedirectPath } from "./routes";

describe("isProtectedPage", () => {
  it("protects /app and its children only", () => {
    expect(isProtectedPage("/app")).toBe(true);
    expect(isProtectedPage("/app/settings")).toBe(true);
    expect(isProtectedPage("/apple")).toBe(false);
    expect(isProtectedPage("/")).toBe(false);
  });
});

describe("safeRedirectPath", () => {
  it("accepts same-site relative paths", () => {
    expect(safeRedirectPath("/app/settings")).toBe("/app/settings");
  });

  it("rejects open-redirect attempts", () => {
    expect(safeRedirectPath("https://evil.example")).toBe("/app");
    expect(safeRedirectPath("//evil.example")).toBe("/app");
    expect(safeRedirectPath("/\\evil.example")).toBe("/app");
    expect(safeRedirectPath(null)).toBe("/app");
  });
});
