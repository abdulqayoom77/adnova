import { afterAll, beforeEach, describe, expect, it } from "vitest";

import { checkDatabaseHealth, Prisma } from "../../src";
import { createTestPrismaClient, resetTestDatabase, uniqueSuffix } from "../../src/testing";

const prisma = createTestPrismaClient();

beforeEach(async () => {
  await resetTestDatabase(prisma);
});

afterAll(async () => {
  await prisma.$disconnect();
});

async function createOrganization(name = "Acme") {
  return prisma.organization.create({ data: { name, slug: `acme-${uniqueSuffix()}` } });
}

describe("database schema", () => {
  it("passes the health probe", async () => {
    expect((await checkDatabaseHealth(prisma)).status).toBe("up");
  });

  it("generates UUID primary keys and defaults", async () => {
    const organization = await createOrganization();
    expect(organization.id).toMatch(/^[0-9a-f-]{36}$/);
    expect(organization.status).toBe("ACTIVE");
  });

  it("enforces one membership per user per organization", async () => {
    const organization = await createOrganization();
    const user = await prisma.user.create({
      data: { name: "Ada", email: `ada-${uniqueSuffix()}@example.test` },
    });
    await prisma.membership.create({
      data: { organizationId: organization.id, userId: user.id, role: "OWNER" },
    });

    await expect(
      prisma.membership.create({ data: { organizationId: organization.id, userId: user.id } }),
    ).rejects.toMatchObject({ code: "P2002" });
  });

  it("scopes workspace slugs to their organization", async () => {
    const first = await createOrganization("First");
    const second = await createOrganization("Second");

    await prisma.workspace.create({
      data: { organizationId: first.id, name: "Main", slug: "main" },
    });
    // Same slug in another organization is allowed …
    await expect(
      prisma.workspace.create({ data: { organizationId: second.id, name: "Main", slug: "main" } }),
    ).resolves.toBeDefined();
    // … but not twice in the same organization.
    await expect(
      prisma.workspace.create({ data: { organizationId: first.id, name: "Main 2", slug: "main" } }),
    ).rejects.toBeInstanceOf(Prisma.PrismaClientKnownRequestError);
  });

  it("rolls back every write in a failed transaction", async () => {
    const slug = `rollback-${uniqueSuffix()}`;
    await expect(
      prisma.$transaction(async (tx) => {
        await tx.organization.create({ data: { name: "Rollback", slug } });
        throw new Error("abort");
      }),
    ).rejects.toThrow("abort");

    expect(await prisma.organization.findUnique({ where: { slug } })).toBeNull();
  });

  it("cascades organization deletion to memberships and workspaces", async () => {
    const organization = await createOrganization();
    const user = await prisma.user.create({
      data: { name: "Grace", email: `grace-${uniqueSuffix()}@example.test` },
    });
    await prisma.membership.create({ data: { organizationId: organization.id, userId: user.id } });
    await prisma.workspace.create({
      data: { organizationId: organization.id, name: "Main", slug: "main" },
    });

    await prisma.organization.delete({ where: { id: organization.id } });

    expect(await prisma.membership.count({ where: { organizationId: organization.id } })).toBe(0);
    expect(await prisma.workspace.count({ where: { organizationId: organization.id } })).toBe(0);
    expect(await prisma.user.findUnique({ where: { id: user.id } })).not.toBeNull();
  });
});
