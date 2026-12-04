import { describe, expect, it } from "vitest";

import { contentSecurityPolicy, securityHeaders } from "./headers";

describe("security headers", () => {
  it("forbids framing, plugins and foreign form targets", () => {
    const csp = contentSecurityPolicy({ isDevelopment: false });
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain("object-src 'none'");
    expect(csp).toContain("form-action 'self'");
    expect(csp).toContain("upgrade-insecure-requests");
    expect(csp).not.toContain("unsafe-eval");
  });

  it("only relaxes eval and websockets in development", () => {
    const csp = contentSecurityPolicy({ isDevelopment: true });
    expect(csp).toContain("'unsafe-eval'");
    expect(csp).toContain("ws:");
    expect(csp).not.toContain("upgrade-insecure-requests");
  });

  it("adds HSTS in production only", () => {
    const keys = (isDevelopment: boolean) =>
      securityHeaders({ isDevelopment }).map((header) => header.key);
    expect(keys(false)).toContain("Strict-Transport-Security");
    expect(keys(true)).not.toContain("Strict-Transport-Security");
  });
});
