import { describe, expect, it } from "vitest";

import {
  INVITATION_TOKEN_PATTERN,
  INVITATION_TTL_MS,
  assertInvitationAcceptable,
  canInviteWithRole,
  generateInvitationToken,
  hashInvitationToken,
  invitableRolesFor,
  invitationExpiry,
  isInvitationExpired,
  normalizeEmail,
  renderInvitationEmail,
  type InvitationForAcceptance,
} from "./invitation";

const now = new Date("2026-12-04T12:00:00.000Z");

const pending: InvitationForAcceptance = {
  id: "inv-1",
  organizationId: "org-1",
  organizationName: "Acme",
  isOrganizationActive: true,
  email: "ana@example.com",
  role: "MEMBER",
  status: "PENDING",
  expiresAt: invitationExpiry(now),
};

const ana = { userId: "user-ana", email: "Ana@Example.com", emailVerified: false };
const options = { now, requireVerifiedEmail: false };

describe("invitation tokens", () => {
  it("generates 256-bit base64url tokens that differ every time", () => {
    const first = generateInvitationToken();
    const second = generateInvitationToken();
    expect(first).toMatch(INVITATION_TOKEN_PATTERN);
    expect(second).toMatch(INVITATION_TOKEN_PATTERN);
    expect(first).not.toBe(second);
  });

  it("hashes deterministically with SHA-256 and never returns the token itself", async () => {
    const token = generateInvitationToken();
    const hash = await hashInvitationToken(token);
    expect(hash).toMatch(/^[0-9a-f]{64}$/);
    expect(await hashInvitationToken(token)).toBe(hash);
    expect(hash).not.toContain(token);
    expect(await hashInvitationToken(generateInvitationToken())).not.toBe(hash);
  });

  it("matches the known SHA-256 test vector", async () => {
    expect(await hashInvitationToken("abc")).toBe(
      "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
    );
  });
});

describe("expiry", () => {
  it("defaults to seven days", () => {
    expect(INVITATION_TTL_MS).toBe(7 * 24 * 60 * 60 * 1000);
    expect(invitationExpiry(now).toISOString()).toBe("2026-12-11T12:00:00.000Z");
  });

  it("is expired at and after the expiry instant", () => {
    const expiresAt = invitationExpiry(now);
    expect(isInvitationExpired({ expiresAt }, new Date(expiresAt.getTime() - 1))).toBe(false);
    expect(isInvitationExpired({ expiresAt }, expiresAt)).toBe(true);
  });
});

describe("normalizeEmail", () => {
  it("trims and lower-cases", () => {
    expect(normalizeEmail("  Ana@Example.COM ")).toBe("ana@example.com");
  });
});

describe("canInviteWithRole", () => {
  it("lets owners invite admins and below, never owners", () => {
    expect(invitableRolesFor("OWNER")).toEqual(["ADMIN", "MANAGER", "MEMBER"]);
    expect(canInviteWithRole("OWNER", "OWNER")).toBe(false);
  });

  it("lets admins invite only roles below their own", () => {
    expect(invitableRolesFor("ADMIN")).toEqual(["MANAGER", "MEMBER"]);
    expect(canInviteWithRole("ADMIN", "ADMIN")).toBe(false);
  });

  it("denies roles without members.invite", () => {
    expect(invitableRolesFor("MANAGER")).toEqual([]);
    expect(invitableRolesFor("MEMBER")).toEqual([]);
  });
});

describe("assertInvitationAcceptable", () => {
  it("accepts a pending, unexpired invitation for the same email (case-insensitive)", () => {
    expect(() => {
      assertInvitationAcceptable(pending, ana, options);
    }).not.toThrow();
  });

  it("rejects unknown tokens as NOT FOUND", () => {
    expect(() => {
      assertInvitationAcceptable(null, ana, options);
    }).toThrow(expect.objectContaining({ code: "RESOURCE_NOT_FOUND" }));
  });

  it("is single use: accepted and revoked invitations are NOT FOUND", () => {
    for (const status of ["ACCEPTED", "REVOKED"] as const) {
      expect(() => {
        assertInvitationAcceptable({ ...pending, status }, ana, options);
      }).toThrow(expect.objectContaining({ code: "RESOURCE_NOT_FOUND" }));
    }
  });

  it("rejects invitations to inactive organizations as NOT FOUND", () => {
    expect(() => {
      assertInvitationAcceptable({ ...pending, isOrganizationActive: false }, ana, options);
    }).toThrow(expect.objectContaining({ code: "RESOURCE_NOT_FOUND" }));
  });

  it("rejects expired invitations as CONFLICT", () => {
    expect(() => {
      assertInvitationAcceptable(pending, ana, { ...options, now: pending.expiresAt });
    }).toThrow(expect.objectContaining({ code: "CONFLICT" }));
  });

  it("is bound to the invited email", () => {
    expect(() => {
      assertInvitationAcceptable(pending, { ...ana, email: "mallory@example.com" }, options);
    }).toThrow(expect.objectContaining({ code: "FORBIDDEN" }));
  });

  it("requires a verified email when verification is enforced", () => {
    const enforced = { ...options, requireVerifiedEmail: true };
    expect(() => {
      assertInvitationAcceptable(pending, ana, enforced);
    }).toThrow(expect.objectContaining({ code: "FORBIDDEN" }));
    expect(() => {
      assertInvitationAcceptable(pending, { ...ana, emailVerified: true }, enforced);
    }).not.toThrow();
  });
});

describe("renderInvitationEmail", () => {
  const input = {
    to: "ana@example.com",
    organizationName: `<script>alert("x")</script> & Co`,
    role: "MANAGER" as const,
    inviteUrl: "https://adnova.vercel.app/invite#token=abc",
    expiresAt: invitationExpiry(now),
  };

  it("includes the link, role and expiry in both parts", () => {
    const email = renderInvitationEmail(input);
    expect(email.to).toBe("ana@example.com");
    expect(email.tag).toBe("organization-invitation");
    expect(email.text).toContain(input.inviteUrl);
    expect(email.text).toContain("as Manager");
    expect(email.html).toContain('href="https://adnova.vercel.app/invite#token=abc"');
    expect(email.text).toContain("Fri, 11 Dec 2026");
  });

  it("escapes the organization name in HTML", () => {
    const { html } = renderInvitationEmail(input);
    expect(html).not.toContain("<script>");
    expect(html).toContain("&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt; &amp; Co");
  });
});
