import { afterAll, beforeEach, describe, expect, it } from "vitest";

import { OrganizationRole } from "@adnova/database";
import { createTestPrismaClient, resetTestDatabase, uniqueSuffix } from "@adnova/database/testing";
import { ORGANIZATION_ROLES } from "@adnova/permissions";
import type { Actor } from "@adnova/shared";

import {
  PrismaInvitationRepository,
  PrismaMemberRepository,
  PrismaOrganizationRepository,
  createInvitationService,
  createMemberService,
  createOrganizationService,
  type InvitationAcceptor,
  type MemberRepository,
  type OrganizationSummary,
} from "@/modules/organizations";
import { PrismaWorkspaceRepository, createWorkspaceService } from "@/modules/workspaces";

/*
 * Tenant-isolation guarantees, verified against a real PostgreSQL database.
 * These tests are the safety net for every future organization-scoped module:
 * a failure here means one customer could see or change another customer's data.
 */

const prisma = createTestPrismaClient();
const organizations = createOrganizationService({
  repository: new PrismaOrganizationRepository(prisma),
});
const workspaces = createWorkspaceService({
  repository: new PrismaWorkspaceRepository(prisma),
  organizations,
});

async function createUser(name: string): Promise<Actor> {
  const user = await prisma.user.create({
    data: { name, email: `${name.toLowerCase()}-${uniqueSuffix()}@example.test` },
  });
  return { userId: user.id };
}

let alice: Actor;
let bob: Actor;
let aliceOrg: OrganizationSummary;
let bobOrg: OrganizationSummary;

beforeEach(async () => {
  await resetTestDatabase(prisma);
  alice = await createUser("Alice");
  bob = await createUser("Bob");
  aliceOrg = await organizations.createOrganization(alice, { name: "Alice Agency" });
  bobOrg = await organizations.createOrganization(bob, { name: "Bob Brand" });
});

afterAll(async () => {
  await prisma.$disconnect();
});

describe("organization access", () => {
  it("creates organizations owned by their creator with a default workspace", async () => {
    expect(aliceOrg.role).toBe("OWNER");
    const list = await workspaces.listWorkspaces(alice, aliceOrg.id);
    expect(list.map((workspace) => workspace.slug)).toEqual(["main"]);
  });

  it("lists only the actor's own organizations", async () => {
    const mine = await organizations.listMyOrganizations(alice);
    expect(mine.map((organization) => organization.id)).toEqual([aliceOrg.id]);
  });

  it("denies non-members with NOT FOUND so other tenants stay invisible", async () => {
    await expect(organizations.requireAccess(bob, aliceOrg.id)).rejects.toMatchObject({
      code: "RESOURCE_NOT_FOUND",
    });
  });

  it("denies access once a membership is suspended", async () => {
    await prisma.membership.update({
      where: { organizationId_userId: { organizationId: aliceOrg.id, userId: alice.userId } },
      data: { status: "SUSPENDED" },
    });
    await expect(organizations.requireAccess(alice, aliceOrg.id)).rejects.toMatchObject({
      code: "RESOURCE_NOT_FOUND",
    });
  });

  it("denies access to members of a suspended organization", async () => {
    await prisma.organization.update({ where: { id: aliceOrg.id }, data: { status: "SUSPENDED" } });
    await expect(organizations.requireAccess(alice, aliceOrg.id)).rejects.toMatchObject({
      code: "RESOURCE_NOT_FOUND",
    });
    expect(await organizations.listMyOrganizations(alice)).toEqual([]);
  });

  it("enforces role permissions inside an organization", async () => {
    const carol = await createUser("Carol");
    await prisma.membership.create({
      data: { organizationId: aliceOrg.id, userId: carol.userId, role: "MEMBER" },
    });

    await expect(workspaces.listWorkspaces(carol, aliceOrg.id)).resolves.toHaveLength(1);
    await expect(
      workspaces.createWorkspace(carol, aliceOrg.id, { name: "Side project", slug: "side" }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
});

describe("cross-organization references", () => {
  it("cannot list or create workspaces in another organization", async () => {
    await expect(workspaces.listWorkspaces(bob, aliceOrg.id)).rejects.toMatchObject({
      code: "RESOURCE_NOT_FOUND",
    });
    await expect(
      workspaces.createWorkspace(bob, aliceOrg.id, { name: "Intrusion", slug: "intrusion" }),
    ).rejects.toMatchObject({ code: "RESOURCE_NOT_FOUND" });
    expect(await prisma.workspace.count({ where: { organizationId: aliceOrg.id } })).toBe(1);
  });

  it("cannot read another tenant's workspace through an organization it does belong to", async () => {
    const [aliceWorkspace] = await workspaces.listWorkspaces(alice, aliceOrg.id);
    if (aliceWorkspace === undefined) throw new Error("expected a default workspace");

    // Bob is a legitimate member of his own org but supplies Alice's workspace id.
    await expect(workspaces.getWorkspace(bob, bobOrg.id, aliceWorkspace.id)).rejects.toMatchObject({
      code: "RESOURCE_NOT_FOUND",
    });
  });
});

describe("invitations", () => {
  const invitations = createInvitationService({
    repository: new PrismaInvitationRepository(prisma),
    organizations,
    email: { send: () => Promise.resolve("disabled") },
    buildInviteUrl: (token) => `https://adnova.vercel.app/invite#token=${token}`,
    requireVerifiedEmail: false,
  });

  function tokenOf(inviteUrl: string): string {
    return new URL(inviteUrl).hash.replace("#token=", "");
  }

  async function invitee(name: string): Promise<InvitationAcceptor> {
    const user = await prisma.user.create({
      data: { name, email: `${name.toLowerCase()}-${uniqueSuffix()}@example.test` },
    });
    return { userId: user.id, email: user.email, emailVerified: false };
  }

  async function addMember(organizationId: string, role: "ADMIN" | "MANAGER" | "MEMBER") {
    const actor = await createUser(`${role}-member`);
    await prisma.membership.create({ data: { organizationId, userId: actor.userId, role } });
    return actor;
  }

  it("stores only the token hash and returns the link once", async () => {
    const dana = await invitee("Dana");
    const issued = await invitations.createInvitation(alice, aliceOrg.id, {
      email: dana.email,
      role: "MEMBER",
    });
    const token = tokenOf(issued.inviteUrl);

    const row = await prisma.invitation.findFirstOrThrow({
      where: { id: issued.invitation.id, organizationId: aliceOrg.id },
    });
    expect(row.tokenHash).not.toContain(token);
    expect(JSON.stringify(row)).not.toContain(token);
    expect(row.expiresAt.getTime() - row.createdAt.getTime()).toBeGreaterThan(
      7 * 24 * 60 * 60 * 1000 - 60_000,
    );
  });

  it("denies creating invitations to non-members and under-privileged members", async () => {
    const manager = await addMember(aliceOrg.id, "MANAGER");
    const input = { email: "someone@example.test", role: "MEMBER" } as const;

    await expect(invitations.createInvitation(bob, aliceOrg.id, input)).rejects.toMatchObject({
      code: "RESOURCE_NOT_FOUND",
    });
    await expect(invitations.createInvitation(manager, aliceOrg.id, input)).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
    expect(await prisma.invitation.count({ where: { organizationId: aliceOrg.id } })).toBe(0);
  });

  it("denies re-issuing to other tenants and under-privileged members", async () => {
    const issued = await invitations.createInvitation(alice, aliceOrg.id, {
      email: "dana@example.test",
      role: "MEMBER",
    });
    const before = await prisma.invitation.findFirstOrThrow({
      where: { id: issued.invitation.id, organizationId: aliceOrg.id },
    });
    const manager = await addMember(aliceOrg.id, "MANAGER");

    await expect(
      invitations.reissueInvitation(bob, aliceOrg.id, issued.invitation.id),
    ).rejects.toMatchObject({ code: "RESOURCE_NOT_FOUND" });
    // Bob owns his organization but supplies Alice's invitation id through it.
    await expect(
      invitations.reissueInvitation(bob, bobOrg.id, issued.invitation.id),
    ).rejects.toMatchObject({ code: "RESOURCE_NOT_FOUND" });
    await expect(
      invitations.reissueInvitation(manager, aliceOrg.id, issued.invitation.id),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });

    const after = await prisma.invitation.findFirstOrThrow({
      where: { id: issued.invitation.id, organizationId: aliceOrg.id },
    });
    expect(after.tokenHash).toBe(before.tokenHash);
  });

  it("re-issuing invalidates the previous link", async () => {
    const dana = await invitee("Dana");
    const first = await invitations.createInvitation(alice, aliceOrg.id, {
      email: dana.email,
      role: "MANAGER",
    });
    const second = await invitations.reissueInvitation(alice, aliceOrg.id, first.invitation.id);

    await expect(
      invitations.acceptInvitation(dana, { token: tokenOf(first.inviteUrl) }),
    ).rejects.toMatchObject({ code: "RESOURCE_NOT_FOUND" });
    await expect(
      invitations.acceptInvitation(dana, { token: tokenOf(second.inviteUrl) }),
    ).resolves.toMatchObject({ organizationId: aliceOrg.id, role: "MANAGER" });
    await expect(organizations.requireAccess(dana, aliceOrg.id)).resolves.toMatchObject({
      role: "MANAGER",
    });
  });

  it("accepting is single use and creates exactly one membership", async () => {
    const dana = await invitee("Dana");
    const issued = await invitations.createInvitation(alice, aliceOrg.id, {
      email: dana.email,
      role: "MEMBER",
    });
    const token = tokenOf(issued.inviteUrl);

    const results = await Promise.allSettled([
      invitations.acceptInvitation(dana, { token }),
      invitations.acceptInvitation(dana, { token }),
    ]);
    expect(results.filter((result) => result.status === "fulfilled")).toHaveLength(1);
    await expect(invitations.acceptInvitation(dana, { token })).rejects.toMatchObject({
      code: "RESOURCE_NOT_FOUND",
    });
    expect(
      await prisma.membership.count({
        where: { organizationId: aliceOrg.id, userId: dana.userId },
      }),
    ).toBe(1);
    const row = await prisma.invitation.findFirstOrThrow({
      where: { id: issued.invitation.id, organizationId: aliceOrg.id },
    });
    expect(row).toMatchObject({ status: "ACCEPTED", acceptedById: dana.userId });
  });

  it("denies accepting to another tenant's user and to an existing under-privileged member", async () => {
    const dana = await invitee("Dana");
    const member = await addMember(aliceOrg.id, "MEMBER");
    const memberUser = await prisma.user.findUniqueOrThrow({ where: { id: member.userId } });
    const bobUser = await prisma.user.findUniqueOrThrow({ where: { id: bob.userId } });
    const issued = await invitations.createInvitation(alice, aliceOrg.id, {
      email: dana.email,
      role: "ADMIN",
    });
    const token = tokenOf(issued.inviteUrl);

    for (const user of [bobUser, memberUser]) {
      await expect(
        invitations.acceptInvitation(
          { userId: user.id, email: user.email, emailVerified: true },
          { token },
        ),
      ).rejects.toMatchObject({ code: "FORBIDDEN" });
    }
    await expect(organizations.requireAccess(bob, aliceOrg.id)).rejects.toMatchObject({
      code: "RESOURCE_NOT_FOUND",
    });
    await expect(organizations.requireAccess(member, aliceOrg.id)).resolves.toMatchObject({
      role: "MEMBER",
    });
    const row = await prisma.invitation.findFirstOrThrow({
      where: { id: issued.invitation.id, organizationId: aliceOrg.id },
    });
    expect(row.status).toBe("PENDING");
  });

  it("rejects expired links and invitations to suspended organizations", async () => {
    const dana = await invitee("Dana");
    const issued = await invitations.createInvitation(alice, aliceOrg.id, {
      email: dana.email,
      role: "MEMBER",
    });
    const token = tokenOf(issued.inviteUrl);

    await prisma.invitation.updateMany({
      where: { id: issued.invitation.id, organizationId: aliceOrg.id },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });
    await expect(invitations.acceptInvitation(dana, { token })).rejects.toMatchObject({
      code: "CONFLICT",
    });

    const fresh = await invitations.reissueInvitation(alice, aliceOrg.id, issued.invitation.id);
    await prisma.organization.update({ where: { id: aliceOrg.id }, data: { status: "SUSPENDED" } });
    await expect(
      invitations.acceptInvitation(dana, { token: tokenOf(fresh.inviteUrl) }),
    ).rejects.toMatchObject({ code: "RESOURCE_NOT_FOUND" });
  });

  it("lists only the organization's own members and pending invitations", async () => {
    await invitations.createInvitation(alice, aliceOrg.id, {
      email: "dana@example.test",
      role: "MEMBER",
    });
    await invitations.createInvitation(bob, bobOrg.id, {
      email: "erin@example.test",
      role: "MEMBER",
    });

    const team = await invitations.getTeam(alice, aliceOrg.id, { page: 1, limit: 20 });
    expect(team.members.items.map((member) => member.userId)).toEqual([alice.userId]);
    expect(team.pendingInvitations.items.map((invitation) => invitation.email)).toEqual([
      "dana@example.test",
    ]);
    await expect(
      invitations.getTeam(bob, aliceOrg.id, { page: 1, limit: 20 }),
    ).rejects.toMatchObject({ code: "RESOURCE_NOT_FOUND" });
  });

  it("allows only one of two concurrent invitations for the same email", async () => {
    const input = { email: "race@example.test", role: "MEMBER" } as const;
    const results = await Promise.allSettled([
      invitations.createInvitation(alice, aliceOrg.id, input),
      invitations.createInvitation(alice, aliceOrg.id, input),
    ]);

    expect(results.filter((result) => result.status === "fulfilled")).toHaveLength(1);
    const [rejected] = results.filter((result) => result.status === "rejected");
    expect(rejected?.reason).toMatchObject({ code: "CONFLICT" });
    expect(
      await prisma.invitation.count({
        where: { organizationId: aliceOrg.id, email: input.email, status: "PENDING" },
      }),
    ).toBe(1);
  });

  it("enforces one pending invitation per email in the database, not only in the service", async () => {
    // Calls the repository directly, past the service's pre-check, as a lost race would.
    const repository = new PrismaInvitationRepository(prisma);
    const row = {
      organizationId: aliceOrg.id,
      email: "dup@example.test",
      role: "MEMBER" as const,
      expiresAt: new Date(Date.now() + 60_000),
      invitedById: alice.userId,
    };
    await repository.create({ ...row, tokenHash: "a".repeat(64) });
    await expect(repository.create({ ...row, tokenHash: "b".repeat(64) })).rejects.toMatchObject({
      code: "CONFLICT",
    });

    // The index is partial: once the invitation is no longer pending, the email can be invited again.
    await prisma.invitation.updateMany({
      where: { organizationId: aliceOrg.id, email: row.email },
      data: { status: "REVOKED" },
    });
    await expect(repository.create({ ...row, tokenHash: "c".repeat(64) })).resolves.toMatchObject({
      invitation: { status: "PENDING" },
    });
  });

  it("rejects duplicate invitations and invitations for existing members", async () => {
    const aliceUser = await prisma.user.findUniqueOrThrow({ where: { id: alice.userId } });
    await expect(
      invitations.createInvitation(alice, aliceOrg.id, {
        email: aliceUser.email,
        role: "MEMBER",
      }),
    ).rejects.toMatchObject({ code: "CONFLICT" });

    await invitations.createInvitation(alice, aliceOrg.id, {
      email: "dana@example.test",
      role: "MEMBER",
    });
    await expect(
      invitations.createInvitation(alice, aliceOrg.id, {
        email: "dana@example.test",
        role: "MEMBER",
      }),
    ).rejects.toMatchObject({ code: "CONFLICT" });
    // The same email may still be invited to another organization.
    await expect(
      invitations.createInvitation(bob, bobOrg.id, { email: "dana@example.test", role: "MEMBER" }),
    ).resolves.toBeDefined();
  });
});

describe("member management", () => {
  const members = createMemberService({
    repository: new PrismaMemberRepository(prisma),
    organizations,
  });

  async function addMember(
    organizationId: string,
    role: "OWNER" | "ADMIN" | "MANAGER" | "MEMBER",
  ): Promise<Actor> {
    const actor = await createUser(`${role}-member`);
    // OWNER cannot be granted through the app (no ownership transfer yet); seed it directly.
    await prisma.membership.create({ data: { organizationId, userId: actor.userId, role } });
    return actor;
  }

  async function roleOf(organizationId: string, actor: Actor) {
    const membership = await prisma.membership.findUnique({
      where: { organizationId_userId: { organizationId, userId: actor.userId } },
      select: { role: true },
    });
    return membership?.role ?? null;
  }

  function activeOwners(organizationId: string) {
    return prisma.membership.count({ where: { organizationId, role: "OWNER", status: "ACTIVE" } });
  }

  it("lets an owner change a role and remove a member", async () => {
    const dana = await addMember(aliceOrg.id, "MEMBER");
    const changed = await members.changeMemberRole(alice, aliceOrg.id, dana.userId, {
      role: "ADMIN",
    });
    expect(changed).toMatchObject({ previousRole: "MEMBER", member: { role: "ADMIN" } });
    expect(await roleOf(aliceOrg.id, dana)).toBe("ADMIN");

    await members.removeMember(alice, aliceOrg.id, dana.userId);
    expect(await roleOf(aliceOrg.id, dana)).toBeNull();
  });

  it("denies another organization's members with NOT FOUND for every action", async () => {
    const dana = await addMember(aliceOrg.id, "MEMBER");
    await expect(
      members.changeMemberRole(bob, aliceOrg.id, dana.userId, { role: "MANAGER" }),
    ).rejects.toMatchObject({ code: "RESOURCE_NOT_FOUND" });
    await expect(members.removeMember(bob, aliceOrg.id, dana.userId)).rejects.toMatchObject({
      code: "RESOURCE_NOT_FOUND",
    });
    await expect(members.leaveOrganization(bob, aliceOrg.id)).rejects.toMatchObject({
      code: "RESOURCE_NOT_FOUND",
    });
    expect(await roleOf(aliceOrg.id, dana)).toBe("MEMBER");
  });

  it("never reaches a member of another organization through your own", async () => {
    const bobsMember = await addMember(bobOrg.id, "MEMBER");
    await expect(
      members.changeMemberRole(alice, aliceOrg.id, bobsMember.userId, { role: "MANAGER" }),
    ).rejects.toMatchObject({ code: "RESOURCE_NOT_FOUND" });
    await expect(members.removeMember(alice, aliceOrg.id, bobsMember.userId)).rejects.toMatchObject(
      { code: "RESOURCE_NOT_FOUND" },
    );
    expect(await roleOf(bobOrg.id, bobsMember)).toBe("MEMBER");
  });

  it("denies under-privileged members with FORBIDDEN", async () => {
    const manager = await addMember(aliceOrg.id, "MANAGER");
    const member = await addMember(aliceOrg.id, "MEMBER");
    await expect(
      members.changeMemberRole(manager, aliceOrg.id, member.userId, { role: "MANAGER" }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(members.removeMember(manager, aliceOrg.id, member.userId)).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
    await expect(
      members.changeMemberRole(member, aliceOrg.id, manager.userId, { role: "MEMBER" }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(await roleOf(aliceOrg.id, member)).toBe("MEMBER");
    expect(await roleOf(aliceOrg.id, manager)).toBe("MANAGER");
  });

  it("rejects rank violations with FORBIDDEN, like invitations", async () => {
    const admin = await addMember(aliceOrg.id, "ADMIN");
    const otherAdmin = await addMember(aliceOrg.id, "ADMIN");
    const member = await addMember(aliceOrg.id, "MEMBER");
    await expect(
      members.changeMemberRole(admin, aliceOrg.id, otherAdmin.userId, { role: "MEMBER" }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(
      members.changeMemberRole(admin, aliceOrg.id, member.userId, { role: "ADMIN" }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(
      members.changeMemberRole(admin, aliceOrg.id, alice.userId, { role: "MEMBER" }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(members.removeMember(admin, aliceOrg.id, alice.userId)).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
    await expect(members.removeMember(admin, aliceOrg.id, otherAdmin.userId)).rejects.toMatchObject(
      { code: "FORBIDDEN" },
    );
    expect(await roleOf(aliceOrg.id, alice)).toBe("OWNER");
    expect(await roleOf(aliceOrg.id, otherAdmin)).toBe("ADMIN");
  });

  it("never demotes, removes or lets the last owner leave", async () => {
    await expect(
      members.changeMemberRole(alice, aliceOrg.id, alice.userId, { role: "ADMIN" }),
    ).rejects.toMatchObject({ code: "CONFLICT" });
    await expect(members.removeMember(alice, aliceOrg.id, alice.userId)).rejects.toMatchObject({
      code: "CONFLICT",
    });
    await expect(members.leaveOrganization(alice, aliceOrg.id)).rejects.toMatchObject({
      code: "CONFLICT",
    });
    expect(await roleOf(aliceOrg.id, alice)).toBe("OWNER");
    expect(await activeOwners(aliceOrg.id)).toBe(1);
  });

  it("lets members leave, and an owner leave while another owner remains", async () => {
    const member = await addMember(aliceOrg.id, "MEMBER");
    await members.leaveOrganization(member, aliceOrg.id);
    expect(await roleOf(aliceOrg.id, member)).toBeNull();

    const carol = await addMember(aliceOrg.id, "OWNER");
    await members.leaveOrganization(alice, aliceOrg.id);
    expect(await roleOf(aliceOrg.id, alice)).toBeNull();
    expect(await roleOf(aliceOrg.id, carol)).toBe("OWNER");
  });

  // Below Prisma's 2 s interactive-transaction maxWait, so a database that runs transactions one at
  // a time (the local `prisma dev` server) can still start the second one after the first.
  const BARRIER_TIMEOUT_MS = 1_000;

  /**
   * The real repository with a barrier between reading and deciding. Each transaction, after its
   * last read (the owner count) and before it decides or writes, waits until the other
   * transaction has also finished its reads, or until the timeout.
   *
   * - Without the organization lock both transactions get past their reads, meet at the barrier
   *   and both write on the basis of "two owners", which leaves none: the test fails.
   * - With the lock the second transaction is blocked on `FOR UPDATE` until the first commits,
   *   so it cannot reach the barrier while the first waits there; the first times out, commits,
   *   and the second then reads the new state. `metAtBarrier()` is false.
   */
  function racingMembers(): {
    service: ReturnType<typeof createMemberService>;
    metAtBarrier: () => boolean;
  } {
    const real = new PrismaMemberRepository(prisma);
    let waiting = 0;
    let spent = false;
    let met = false;
    let releaseAll: () => void = () => undefined;
    const allArrived = new Promise<void>((resolve) => {
      releaseAll = resolve;
    });
    async function afterReads(): Promise<void> {
      if (spent) return; // The other transaction already passed the barrier and committed.
      if (waiting > 0) {
        // The other transaction finished its reads and is still waiting: both read before either
        // wrote. Only possible without the lock.
        met = true;
        releaseAll();
        return;
      }
      waiting += 1;
      let timer: ReturnType<typeof setTimeout> | undefined;
      const timeout = new Promise<void>((resolve) => {
        timer = setTimeout(resolve, BARRIER_TIMEOUT_MS);
      });
      await Promise.race([allArrived, timeout]);
      clearTimeout(timer);
      waiting -= 1;
      spent = true;
    }
    const repository: MemberRepository = {
      withLockedMemberships: (organizationId, work) =>
        real.withLockedMemberships(organizationId, (memberships) =>
          work({
            findMember: (userId) => memberships.findMember(userId),
            countActiveOwners: async () => {
              const count = await memberships.countActiveOwners();
              await afterReads();
              return count;
            },
            updateRole: (userId, role) => memberships.updateRole(userId, role),
            remove: (userId) => memberships.remove(userId),
          }),
        ),
    };
    return {
      service: createMemberService({ repository, organizations }),
      metAtBarrier: () => met,
    };
  }

  it("never leaves zero owners when two owners demote each other at the same time", async () => {
    const carol = await addMember(aliceOrg.id, "OWNER");
    const race = racingMembers();

    const results = await Promise.allSettled([
      race.service.changeMemberRole(alice, aliceOrg.id, carol.userId, { role: "ADMIN" }),
      race.service.changeMemberRole(carol, aliceOrg.id, alice.userId, { role: "ADMIN" }),
    ]);

    expect(await activeOwners(aliceOrg.id)).toBe(1);
    expect(results.filter((result) => result.status === "fulfilled")).toHaveLength(1);
    // The loser was demoted first, so it now acts as an admin on an owner: a rank violation.
    expect(results.find((result) => result.status === "rejected")).toMatchObject({
      reason: { code: "FORBIDDEN" },
    });
    expect(race.metAtBarrier()).toBe(false);
  });

  it("never leaves zero owners when two owners leave at the same time", async () => {
    const carol = await addMember(aliceOrg.id, "OWNER");
    const race = racingMembers();

    const results = await Promise.allSettled([
      race.service.leaveOrganization(alice, aliceOrg.id),
      race.service.leaveOrganization(carol, aliceOrg.id),
    ]);

    expect(await activeOwners(aliceOrg.id)).toBe(1);
    expect(results.filter((result) => result.status === "fulfilled")).toHaveLength(1);
    expect(results.find((result) => result.status === "rejected")).toMatchObject({
      reason: { code: "CONFLICT" },
    });
    expect(race.metAtBarrier()).toBe(false);
  });

  it("takes effect immediately: a removed member loses access, a demoted one loses permissions", async () => {
    const admin = await addMember(aliceOrg.id, "ADMIN");
    const member = await addMember(aliceOrg.id, "MEMBER");
    await expect(organizations.requireAccess(member, aliceOrg.id)).resolves.toMatchObject({
      role: "MEMBER",
    });

    await members.removeMember(admin, aliceOrg.id, member.userId);
    await expect(organizations.requireAccess(member, aliceOrg.id)).rejects.toMatchObject({
      code: "RESOURCE_NOT_FOUND",
    });
    await expect(workspaces.listWorkspaces(member, aliceOrg.id)).rejects.toMatchObject({
      code: "RESOURCE_NOT_FOUND",
    });
    expect(await organizations.listMyOrganizations(member)).toEqual([]);

    await members.changeMemberRole(alice, aliceOrg.id, admin.userId, { role: "MEMBER" });
    await expect(
      organizations.requireAccess(admin, aliceOrg.id, "members.remove"),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
});

describe("schema and policy stay in sync", () => {
  it("uses the same organization roles in the database and the permission policy", () => {
    expect([...Object.values(OrganizationRole)].sort()).toEqual([...ORGANIZATION_ROLES].sort());
  });
});
