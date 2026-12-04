import { describe, expect, it } from "vitest";

import type { OrganizationRole } from "@adnova/permissions";

import type { MemberSummary } from "../domain/organization";

import { createMemberService } from "./member-service";
import { createOrganizationService } from "./organization-service";
import type { LockedMemberships, MemberRepository, OrganizationRepository } from "./ports";

const ORG_ID = "0192f5b4-6c1a-7d3e-9a2b-1c2d3e4f5a6b";
const OTHER_ORG_ID = "0192f5b4-6c1a-7d3e-9a2b-1c2d3e4f5a6c";

const id = (suffix: number) => `0192f5b4-6c1a-7d3e-9a2b-${String(suffix).padStart(12, "0")}`;
const OWNER = id(1);
const SECOND_OWNER = id(2);
const ADMIN = id(3);
const MANAGER = id(4);
const MEMBER = id(5);
const OUTSIDER = id(6);
const UNKNOWN = id(99);

/** In-memory fake with the same contract as PrismaMemberRepository, locking by queueing. */
function setup(initial: Record<string, OrganizationRole> = {}) {
  const rows = new Map<string, MemberSummary>();
  const add = (organizationId: string, userId: string, role: OrganizationRole) => {
    rows.set(`${organizationId}:${userId}`, {
      userId,
      name: userId,
      email: `${userId}@example.com`,
      role,
      status: "ACTIVE",
    });
  };
  for (const [userId, role] of Object.entries({
    [OWNER]: "OWNER",
    [ADMIN]: "ADMIN",
    [MANAGER]: "MANAGER",
    [MEMBER]: "MEMBER",
    ...initial,
  } satisfies Record<string, OrganizationRole>)) {
    add(ORG_ID, userId, role);
  }
  add(OTHER_ORG_ID, OUTSIDER, "OWNER");

  const organizationRepository: OrganizationRepository = {
    findActiveMembershipRole: (organizationId, userId) => {
      const row = rows.get(`${organizationId}:${userId}`);
      return Promise.resolve(row?.status === "ACTIVE" ? row.role : null);
    },
    listActiveForUser: () => Promise.resolve([]),
    isSlugTaken: () => Promise.resolve(false),
    createWithOwner: () => Promise.reject(new Error("not used")),
  };

  let queue: Promise<unknown> = Promise.resolve();
  const repository: MemberRepository = {
    withLockedMemberships(organizationId, work) {
      // Writes are staged and applied only if `work` succeeds, like a rolled-back transaction.
      const run = async () => {
        const staged = new Map(rows);
        const memberships: LockedMemberships = {
          findMember: (userId) =>
            Promise.resolve(staged.get(`${organizationId}:${userId}`) ?? null),
          countActiveOwners: () =>
            Promise.resolve(
              [...staged].filter(
                ([key, row]) =>
                  key.startsWith(`${organizationId}:`) &&
                  row.role === "OWNER" &&
                  row.status === "ACTIVE",
              ).length,
            ),
          updateRole: (userId, role) => {
            const key = `${organizationId}:${userId}`;
            const row = staged.get(key);
            if (row === undefined) return Promise.reject(new Error("missing"));
            const updated = { ...row, role };
            staged.set(key, updated);
            return Promise.resolve(updated);
          },
          remove: (userId) => {
            staged.delete(`${organizationId}:${userId}`);
            return Promise.resolve();
          },
        };
        const result = await work(memberships);
        rows.clear();
        for (const [key, row] of staged) rows.set(key, row);
        return result;
      };
      const next = queue.then(run, run);
      queue = next.catch(() => undefined);
      return next;
    },
  };

  const organizations = createOrganizationService({ repository: organizationRepository });
  const service = createMemberService({ repository, organizations });
  const roleOf = (userId: string) => rows.get(`${ORG_ID}:${userId}`)?.role ?? null;
  return { service, roleOf };
}

const as = (userId: string) => ({ userId });

describe("changeMemberRole", () => {
  it("changes a lower-ranked member's role and reports the previous one", async () => {
    const { service, roleOf } = setup();
    const changed = await service.changeMemberRole(as(ADMIN), ORG_ID, MEMBER, { role: "MANAGER" });
    expect(changed).toMatchObject({ previousRole: "MEMBER", member: { role: "MANAGER" } });
    expect(roleOf(MEMBER)).toBe("MANAGER");
  });

  it("returns 404 for non-members, unknown and malformed member ids", async () => {
    const { service } = setup();
    await expect(
      service.changeMemberRole(as(OUTSIDER), ORG_ID, MEMBER, { role: "MANAGER" }),
    ).rejects.toMatchObject({ code: "RESOURCE_NOT_FOUND" });
    await expect(
      service.changeMemberRole(as(ADMIN), ORG_ID, UNKNOWN, { role: "MANAGER" }),
    ).rejects.toMatchObject({ code: "RESOURCE_NOT_FOUND" });
    await expect(
      service.changeMemberRole(as(ADMIN), ORG_ID, "not-a-uuid", { role: "MANAGER" }),
    ).rejects.toMatchObject({ code: "RESOURCE_NOT_FOUND" });
  });

  it("returns 403 without members.manage_roles", async () => {
    const { service, roleOf } = setup();
    await expect(
      service.changeMemberRole(as(MANAGER), ORG_ID, MEMBER, { role: "MANAGER" }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(roleOf(MEMBER)).toBe("MEMBER");
  });

  it("returns 403 for rank violations and writes nothing", async () => {
    const { service, roleOf } = setup();
    await expect(
      service.changeMemberRole(as(ADMIN), ORG_ID, OWNER, { role: "MEMBER" }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(
      service.changeMemberRole(as(ADMIN), ORG_ID, MEMBER, { role: "ADMIN" }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(roleOf(OWNER)).toBe("OWNER");
    expect(roleOf(MEMBER)).toBe("MEMBER");
  });

  it("refuses to demote the last owner", async () => {
    const { service, roleOf } = setup();
    await expect(
      service.changeMemberRole(as(OWNER), ORG_ID, OWNER, { role: "ADMIN" }),
    ).rejects.toMatchObject({ code: "CONFLICT" });
    expect(roleOf(OWNER)).toBe("OWNER");
  });

  it("re-reads the actor under the lock: a demoted owner can no longer demote", async () => {
    const { service, roleOf } = setup({ [SECOND_OWNER]: "OWNER" });
    const [first, second] = await Promise.allSettled([
      service.changeMemberRole(as(OWNER), ORG_ID, SECOND_OWNER, { role: "ADMIN" }),
      service.changeMemberRole(as(SECOND_OWNER), ORG_ID, OWNER, { role: "ADMIN" }),
    ]);
    expect(first.status).toBe("fulfilled");
    // Now an admin acting on an owner: a rank violation.
    expect(second).toMatchObject({ status: "rejected", reason: { code: "FORBIDDEN" } });
    expect(roleOf(OWNER)).toBe("OWNER");
    expect(roleOf(SECOND_OWNER)).toBe("ADMIN");
  });
});

describe("removeMember", () => {
  it("removes a lower-ranked member", async () => {
    const { service, roleOf } = setup();
    await expect(service.removeMember(as(ADMIN), ORG_ID, MANAGER)).resolves.toEqual({
      userId: MANAGER,
      role: "MANAGER",
    });
    expect(roleOf(MANAGER)).toBeNull();
  });

  it("returns 403 without members.remove and for peers and owners, 409 for yourself", async () => {
    const { service } = setup({ [id(7)]: "ADMIN" });
    await expect(service.removeMember(as(MANAGER), ORG_ID, MEMBER)).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
    await expect(service.removeMember(as(ADMIN), ORG_ID, id(7))).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
    await expect(service.removeMember(as(ADMIN), ORG_ID, OWNER)).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
    await expect(service.removeMember(as(ADMIN), ORG_ID, ADMIN)).rejects.toMatchObject({
      code: "CONFLICT",
    });
  });

  it("returns 404 to another organization's owner", async () => {
    const { service } = setup();
    await expect(service.removeMember(as(OUTSIDER), ORG_ID, MEMBER)).rejects.toMatchObject({
      code: "RESOURCE_NOT_FOUND",
    });
  });
});

describe("leaveOrganization", () => {
  it("lets a member leave", async () => {
    const { service, roleOf } = setup();
    await service.leaveOrganization(as(MEMBER), ORG_ID);
    expect(roleOf(MEMBER)).toBeNull();
  });

  it("refuses the last owner, and allows an owner when another owner remains", async () => {
    const { service, roleOf } = setup();
    await expect(service.leaveOrganization(as(OWNER), ORG_ID)).rejects.toMatchObject({
      code: "CONFLICT",
    });
    expect(roleOf(OWNER)).toBe("OWNER");

    const withTwo = setup({ [SECOND_OWNER]: "OWNER" });
    await withTwo.service.leaveOrganization(as(OWNER), ORG_ID);
    expect(withTwo.roleOf(OWNER)).toBeNull();
  });

  it("returns 404 to non-members", async () => {
    const { service } = setup();
    await expect(service.leaveOrganization(as(OUTSIDER), ORG_ID)).rejects.toMatchObject({
      code: "RESOURCE_NOT_FOUND",
    });
  });
});
