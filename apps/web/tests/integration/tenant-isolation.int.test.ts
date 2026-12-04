import { afterAll, beforeEach, describe, expect, it } from "vitest";

import { OrganizationRole } from "@adnova/database";
import { createTestPrismaClient, resetTestDatabase, uniqueSuffix } from "@adnova/database/testing";
import { ORGANIZATION_ROLES } from "@adnova/permissions";
import type { Actor } from "@adnova/shared";

import {
  PrismaOrganizationRepository,
  createOrganizationService,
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

describe("schema and policy stay in sync", () => {
  it("uses the same organization roles in the database and the permission policy", () => {
    expect([...Object.values(OrganizationRole)].sort()).toEqual([...ORGANIZATION_ROLES].sort());
  });
});
