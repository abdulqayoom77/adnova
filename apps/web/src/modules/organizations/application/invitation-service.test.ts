import { describe, expect, it } from "vitest";

import type { OrganizationRole } from "@adnova/permissions";
import {
  ConflictError,
  type EmailDeliveryStatus,
  type EmailMessage,
  type EmailSender,
} from "@adnova/shared";

import {
  INVITATION_TTL_MS,
  hashInvitationToken,
  type InvitationStatus,
  type InvitationSummary,
} from "../domain/invitation";

import { createInvitationService } from "./invitation-service";
import { createOrganizationService } from "./organization-service";
import type { InvitationRepository, OrganizationRepository } from "./ports";

const ORG_ID = "0192f5b4-6c1a-7d3e-9a2b-1c2d3e4f5a6b";
const OTHER_ORG_ID = "0192f5b4-6c1a-7d3e-9a2b-1c2d3e4f5a6c";
const UNKNOWN_ID = "0192f5b4-6c1a-7d3e-9a2b-000000000000";
const START = new Date("2026-12-04T12:00:00.000Z");

interface StoredInvitation extends InvitationSummary {
  organizationId: string;
  tokenHash: string;
  status: InvitationStatus;
  expiresAt: Date;
}

/** In-memory fakes with the same contract as the Prisma repositories. */
function setup(
  options: { emailStatus?: EmailDeliveryStatus; requireVerifiedEmail?: boolean } = {},
) {
  const memberships = new Map<string, OrganizationRole>([
    [`${ORG_ID}:owner`, "OWNER"],
    [`${ORG_ID}:admin`, "ADMIN"],
    [`${ORG_ID}:manager`, "MANAGER"],
    [`${ORG_ID}:member`, "MEMBER"],
    [`${OTHER_ORG_ID}:outsider`, "OWNER"],
  ]);
  const memberEmails = new Map<string, string>([[`${ORG_ID}:existing@example.com`, "existing"]]);
  const invitations: StoredInvitation[] = [];
  const sent: EmailMessage[] = [];
  let clock = START;
  let tokenCounter = 0;

  const organizationRepository: OrganizationRepository = {
    findActiveMembershipRole: (organizationId, userId) =>
      Promise.resolve(memberships.get(`${organizationId}:${userId}`) ?? null),
    listActiveForUser: () => Promise.resolve([]),
    isSlugTaken: () => Promise.resolve(false),
    createWithOwner: () => Promise.reject(new Error("not used")),
  };

  const summary = (stored: StoredInvitation): InvitationSummary => ({
    id: stored.id,
    email: stored.email,
    role: stored.role,
    status: stored.status,
    expiresAt: stored.expiresAt,
    createdAt: stored.createdAt,
  });

  const repository: InvitationRepository = {
    hasMemberWithEmail: (organizationId, email) =>
      Promise.resolve(memberEmails.has(`${organizationId}:${email}`)),
    hasPendingInvitation: (organizationId, email) =>
      Promise.resolve(
        invitations.some(
          (stored) =>
            stored.organizationId === organizationId &&
            stored.email === email &&
            stored.status === "PENDING",
        ),
      ),
    create: (input) => {
      const stored: StoredInvitation = {
        ...input,
        id: `0192f5b4-6c1a-7d3e-9a2b-${String(invitations.length + 1).padStart(12, "0")}`,
        status: "PENDING",
        createdAt: clock,
      };
      invitations.push(stored);
      return Promise.resolve({ invitation: summary(stored), organizationName: "Acme" });
    },
    reissue: (input) => {
      const stored = invitations.find(
        (candidate) =>
          candidate.id === input.invitationId &&
          candidate.organizationId === input.organizationId &&
          candidate.status === "PENDING",
      );
      if (stored === undefined) return Promise.resolve(null);
      stored.tokenHash = input.tokenHash;
      stored.expiresAt = input.expiresAt;
      return Promise.resolve({ invitation: summary(stored), organizationName: "Acme" });
    },
    findPendingById: (organizationId, invitationId) => {
      const stored = invitations.find(
        (candidate) =>
          candidate.id === invitationId &&
          candidate.organizationId === organizationId &&
          candidate.status === "PENDING",
      );
      return Promise.resolve(stored === undefined ? null : summary(stored));
    },
    findByTokenHash: (tokenHash) => {
      const stored = invitations.find((candidate) => candidate.tokenHash === tokenHash);
      return Promise.resolve(
        stored === undefined
          ? null
          : {
              ...summary(stored),
              organizationId: stored.organizationId,
              organizationName: "Acme",
              isOrganizationActive: true,
            },
      );
    },
    accept: (input) => {
      const stored = invitations.find(
        (candidate) =>
          candidate.id === input.invitationId &&
          candidate.tokenHash === input.tokenHash &&
          candidate.status === "PENDING" &&
          candidate.expiresAt > input.acceptedAt,
      );
      if (stored === undefined) return Promise.resolve(false);
      const key = `${stored.organizationId}:${input.userId}`;
      if (memberships.has(key)) {
        return Promise.reject(new ConflictError("You already belong to this organization"));
      }
      stored.status = "ACCEPTED";
      memberships.set(key, stored.role);
      return Promise.resolve(true);
    },
    listPending: (organizationId) => {
      const items = invitations
        .filter((stored) => stored.organizationId === organizationId && stored.status === "PENDING")
        .map(summary);
      return Promise.resolve({ items, total: items.length });
    },
    listMembers: (organizationId) => {
      const items = [...memberships]
        .filter(([key]) => key.startsWith(`${organizationId}:`))
        .map(([key, role]) => {
          const userId = key.slice(organizationId.length + 1);
          return {
            userId,
            name: userId,
            email: `${userId}@example.com`,
            role,
            status: "ACTIVE" as const,
          };
        });
      return Promise.resolve({ items, total: items.length });
    },
    countActiveOwners: (organizationId) =>
      Promise.resolve(
        [...memberships].filter(
          ([key, role]) => key.startsWith(`${organizationId}:`) && role === "OWNER",
        ).length,
      ),
  };

  const email: EmailSender = {
    send: (message) => {
      sent.push(message);
      return Promise.resolve(options.emailStatus ?? "disabled");
    },
  };

  const service = createInvitationService({
    repository,
    organizations: createOrganizationService({ repository: organizationRepository }),
    email,
    buildInviteUrl: (token) => `https://adnova.vercel.app/invite#token=${token}`,
    requireVerifiedEmail: options.requireVerifiedEmail ?? false,
    now: () => clock,
    generateToken: () => {
      tokenCounter += 1;
      return `token${String(tokenCounter)}`.padEnd(43, "x");
    },
  });

  return {
    service,
    invitations,
    memberships,
    sent,
    advance: (ms: number) => {
      clock = new Date(clock.getTime() + ms);
    },
  };
}

const owner = { userId: "owner" };
const admin = { userId: "admin" };
const manager = { userId: "manager" };
const outsider = { userId: "outsider" };
const ana = { userId: "ana", email: "ana@example.com", emailVerified: false };

function tokenOf(inviteUrl: string): string {
  const token = new URL(inviteUrl).hash.replace("#token=", "");
  if (token === "") throw new Error("invite URL has no token");
  return token;
}

describe("createInvitation", () => {
  it("returns the link once, stores only the token hash and expires in 7 days", async () => {
    const { service, invitations } = setup();

    const issued = await service.createInvitation(owner, ORG_ID, {
      email: "ana@example.com",
      role: "MEMBER",
    });

    const token = tokenOf(issued.inviteUrl);
    expect(issued.inviteUrl).toBe(`https://adnova.vercel.app/invite#token=${token}`);
    expect(issued.invitation).toMatchObject({ email: "ana@example.com", status: "PENDING" });
    expect(issued.invitation.expiresAt.getTime() - START.getTime()).toBe(INVITATION_TTL_MS);
    expect(invitations[0]?.tokenHash).toBe(await hashInvitationToken(token));
    expect(JSON.stringify(invitations)).not.toContain(token);
  });

  it("returns the link even when email delivery is disabled", async () => {
    const { service, sent } = setup({ emailStatus: "disabled" });
    const issued = await service.createInvitation(owner, ORG_ID, {
      email: "ana@example.com",
      role: "MEMBER",
    });
    expect(issued.emailDelivery).toBe("disabled");
    expect(issued.inviteUrl).toContain("#token=");
    expect(sent).toHaveLength(1);
  });

  it("sends the invitation email when a provider is configured", async () => {
    const { service, sent } = setup({ emailStatus: "sent" });
    const issued = await service.createInvitation(owner, ORG_ID, {
      email: "ana@example.com",
      role: "MANAGER",
    });
    expect(issued.emailDelivery).toBe("sent");
    expect(sent[0]).toMatchObject({ to: "ana@example.com", tag: "organization-invitation" });
    expect(sent[0]?.text).toContain(issued.inviteUrl);
  });

  it("still returns the link when email delivery fails", async () => {
    const { service } = setup({ emailStatus: "failed" });
    const issued = await service.createInvitation(owner, ORG_ID, {
      email: "ana@example.com",
      role: "MEMBER",
    });
    expect(issued.emailDelivery).toBe("failed");
    expect(issued.inviteUrl).toContain("#token=");
  });

  it("denies members without members.invite (FORBIDDEN) and non-members (NOT FOUND)", async () => {
    const { service, invitations } = setup();
    const input = { email: "ana@example.com", role: "MEMBER" } as const;
    await expect(service.createInvitation(manager, ORG_ID, input)).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
    await expect(service.createInvitation(outsider, ORG_ID, input)).rejects.toMatchObject({
      code: "RESOURCE_NOT_FOUND",
    });
    expect(invitations).toHaveLength(0);
  });

  it("prevents admins from inviting admins", async () => {
    const { service } = setup();
    await expect(
      service.createInvitation(admin, ORG_ID, { email: "ana@example.com", role: "ADMIN" }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  it("rejects existing members and duplicate pending invitations", async () => {
    const { service } = setup();
    await expect(
      service.createInvitation(owner, ORG_ID, { email: "existing@example.com", role: "MEMBER" }),
    ).rejects.toMatchObject({ code: "CONFLICT" });

    await service.createInvitation(owner, ORG_ID, { email: "ana@example.com", role: "MEMBER" });
    await expect(
      service.createInvitation(owner, ORG_ID, { email: "ana@example.com", role: "MEMBER" }),
    ).rejects.toMatchObject({ code: "CONFLICT" });
  });
});

describe("reissueInvitation", () => {
  it("issues a new link, invalidates the old one and resets the expiry", async () => {
    const { service, advance } = setup();
    const first = await service.createInvitation(owner, ORG_ID, {
      email: "ana@example.com",
      role: "MEMBER",
    });
    advance(6 * 24 * 60 * 60 * 1000);

    const second = await service.reissueInvitation(owner, ORG_ID, first.invitation.id);

    expect(second.invitation.id).toBe(first.invitation.id);
    expect(tokenOf(second.inviteUrl)).not.toBe(tokenOf(first.inviteUrl));
    expect(second.invitation.expiresAt.getTime()).toBeGreaterThan(
      first.invitation.expiresAt.getTime(),
    );
    await expect(
      service.acceptInvitation(ana, { token: tokenOf(first.inviteUrl) }),
    ).rejects.toMatchObject({ code: "RESOURCE_NOT_FOUND" });
    await expect(
      service.acceptInvitation(ana, { token: tokenOf(second.inviteUrl) }),
    ).resolves.toMatchObject({ organizationId: ORG_ID, role: "MEMBER" });
  });

  it("can revive an expired invitation", async () => {
    const { service, advance } = setup();
    const first = await service.createInvitation(owner, ORG_ID, {
      email: "ana@example.com",
      role: "MEMBER",
    });
    advance(INVITATION_TTL_MS + 1);
    const second = await service.reissueInvitation(owner, ORG_ID, first.invitation.id);
    await expect(
      service.acceptInvitation(ana, { token: tokenOf(second.inviteUrl) }),
    ).resolves.toMatchObject({ organizationId: ORG_ID });
  });

  it("denies under-privileged members, non-members and unknown or malformed ids", async () => {
    const { service } = setup();
    const { invitation } = await service.createInvitation(owner, ORG_ID, {
      email: "ana@example.com",
      role: "MEMBER",
    });
    await expect(service.reissueInvitation(manager, ORG_ID, invitation.id)).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
    await expect(service.reissueInvitation(outsider, ORG_ID, invitation.id)).rejects.toMatchObject({
      code: "RESOURCE_NOT_FOUND",
    });
    await expect(
      service.reissueInvitation(outsider, OTHER_ORG_ID, invitation.id),
    ).rejects.toMatchObject({ code: "RESOURCE_NOT_FOUND" });
    await expect(service.reissueInvitation(owner, ORG_ID, UNKNOWN_ID)).rejects.toMatchObject({
      code: "RESOURCE_NOT_FOUND",
    });
    await expect(service.reissueInvitation(owner, ORG_ID, "not-a-uuid")).rejects.toMatchObject({
      code: "RESOURCE_NOT_FOUND",
    });
  });

  it("prevents admins from re-issuing an admin invitation", async () => {
    const { service } = setup();
    const { invitation } = await service.createInvitation(owner, ORG_ID, {
      email: "ana@example.com",
      role: "ADMIN",
    });
    await expect(service.reissueInvitation(admin, ORG_ID, invitation.id)).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
  });
});

describe("acceptInvitation", () => {
  async function invited(context: ReturnType<typeof setup>) {
    const issued = await context.service.createInvitation(owner, ORG_ID, {
      email: "ana@example.com",
      role: "MANAGER",
    });
    return tokenOf(issued.inviteUrl);
  }

  it("creates the membership with the invited role", async () => {
    const context = setup();
    const token = await invited(context);
    await expect(
      context.service.acceptInvitation({ ...ana, email: "Ana@Example.com" }, { token }),
    ).resolves.toEqual({ organizationId: ORG_ID, organizationName: "Acme", role: "MANAGER" });
    expect(context.memberships.get(`${ORG_ID}:ana`)).toBe("MANAGER");
  });

  it("is single use", async () => {
    const context = setup();
    const token = await invited(context);
    await context.service.acceptInvitation(ana, { token });
    await expect(context.service.acceptInvitation(ana, { token })).rejects.toMatchObject({
      code: "RESOURCE_NOT_FOUND",
    });
  });

  it("rejects expired links", async () => {
    const context = setup();
    const token = await invited(context);
    context.advance(INVITATION_TTL_MS);
    await expect(context.service.acceptInvitation(ana, { token })).rejects.toMatchObject({
      code: "CONFLICT",
    });
  });

  it("is bound to the invited email: other users (any tenant or role) are denied", async () => {
    const context = setup();
    const token = await invited(context);
    for (const userId of ["outsider", "member", "owner"]) {
      await expect(
        context.service.acceptInvitation(
          { userId, email: `${userId}@example.com`, emailVerified: true },
          { token },
        ),
      ).rejects.toMatchObject({ code: "FORBIDDEN" });
    }
    expect(context.memberships.has(`${ORG_ID}:outsider`)).toBe(false);
    // The link still works for the right person afterwards.
    await expect(context.service.acceptInvitation(ana, { token })).resolves.toBeDefined();
  });

  it("requires a verified email when verification is enforced", async () => {
    const context = setup({ requireVerifiedEmail: true });
    const token = await invited(context);
    await expect(context.service.acceptInvitation(ana, { token })).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
    await expect(
      context.service.acceptInvitation({ ...ana, emailVerified: true }, { token }),
    ).resolves.toMatchObject({ role: "MANAGER" });
  });

  it("rejects unknown tokens", async () => {
    const { service } = setup();
    await expect(service.acceptInvitation(ana, { token: "z".repeat(43) })).rejects.toMatchObject({
      code: "RESOURCE_NOT_FOUND",
    });
  });
});

describe("getTeam", () => {
  it("shows pending invitations with their expiry state and invitable roles to inviters", async () => {
    const { service, advance } = setup();
    await service.createInvitation(owner, ORG_ID, { email: "ana@example.com", role: "MEMBER" });
    advance(INVITATION_TTL_MS);

    const team = await service.getTeam(admin, ORG_ID, { page: 1, limit: 20 });
    expect(team.invitableRoles).toEqual(["MANAGER", "MEMBER"]);
    expect(team.pendingInvitations.items).toEqual([
      expect.objectContaining({ email: "ana@example.com", isExpired: true }),
    ]);
  });

  it("hides pending invitations from members who cannot invite", async () => {
    const { service } = setup();
    await service.createInvitation(owner, ORG_ID, { email: "ana@example.com", role: "MEMBER" });
    const team = await service.getTeam({ userId: "member" }, ORG_ID, { page: 1, limit: 20 });
    expect(team.invitableRoles).toEqual([]);
    expect(team.pendingInvitations).toEqual({ items: [], total: 0 });
  });

  it("tells each viewer which members they may manage, and that the only owner cannot leave", async () => {
    const { service } = setup();

    const asOwner = await service.getTeam(owner, ORG_ID, { page: 1, limit: 20 });
    const byId = new Map(asOwner.members.items.map((member) => [member.userId, member]));
    expect(byId.get("owner")).toMatchObject({
      isSelf: true,
      assignableRoles: [],
      canRemove: false,
    });
    expect(byId.get("admin")).toMatchObject({
      isSelf: false,
      assignableRoles: ["MANAGER", "MEMBER"],
      canRemove: true,
    });
    expect(asOwner.canLeave).toBe(false);

    const asAdmin = await service.getTeam(admin, ORG_ID, { page: 1, limit: 20 });
    const adminView = new Map(asAdmin.members.items.map((member) => [member.userId, member]));
    expect(adminView.get("owner")).toMatchObject({ assignableRoles: [], canRemove: false });
    expect(adminView.get("admin")).toMatchObject({ assignableRoles: ["MANAGER", "MEMBER"] });
    expect(adminView.get("member")).toMatchObject({
      assignableRoles: ["MANAGER"],
      canRemove: true,
    });
    expect(asAdmin.canLeave).toBe(true);

    const asMember = await service.getTeam({ userId: "member" }, ORG_ID, { page: 1, limit: 20 });
    expect(asMember.members.items.every((member) => member.assignableRoles.length === 0)).toBe(
      true,
    );
    expect(asMember.members.items.every((member) => !member.canRemove)).toBe(true);
  });

  it("denies non-members", async () => {
    const { service } = setup();
    await expect(service.getTeam(outsider, ORG_ID, { page: 1, limit: 20 })).rejects.toMatchObject({
      code: "RESOURCE_NOT_FOUND",
    });
  });
});
