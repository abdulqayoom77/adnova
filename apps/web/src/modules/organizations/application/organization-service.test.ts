import { describe, expect, it } from "vitest";

import type { OrganizationRole } from "@adnova/permissions";

import type { OrganizationSummary } from "../domain/organization";

import { createOrganizationService } from "./organization-service";
import type { OrganizationRepository } from "./ports";

const ORG_ID = "0192f5b4-6c1a-7d3e-9a2b-1c2d3e4f5a6b";

/** In-memory fake: exercises service rules without a database. */
function fakeRepository(seed: { memberships?: Record<string, OrganizationRole> } = {}) {
  const takenSlugs = new Set<string>();
  const memberships = new Map(Object.entries(seed.memberships ?? {}));
  const created: Parameters<OrganizationRepository["createWithOwner"]>[0][] = [];

  const repository: OrganizationRepository = {
    findActiveMembershipRole: (organizationId, userId) =>
      Promise.resolve(memberships.get(`${organizationId}:${userId}`) ?? null),
    listActiveForUser: () => Promise.resolve([]),
    isSlugTaken: (slug) => Promise.resolve(takenSlugs.has(slug)),
    createWithOwner: (input) => {
      created.push(input);
      takenSlugs.add(input.slug);
      const summary: OrganizationSummary = {
        id: ORG_ID,
        name: input.name,
        slug: input.slug,
        role: "OWNER",
      };
      return Promise.resolve(summary);
    },
  };
  return { repository, takenSlugs, created };
}

const actor = { userId: "user-1" };

describe("createOrganization", () => {
  it("derives a slug from the name and creates a default workspace", async () => {
    const { repository, created } = fakeRepository();
    const service = createOrganizationService({ repository });

    const organization = await service.createOrganization(actor, { name: "Acme Studio" });

    expect(organization).toMatchObject({ slug: "acme-studio", role: "OWNER" });
    expect(created[0]).toMatchObject({
      ownerId: "user-1",
      defaultWorkspace: { slug: "main" },
    });
  });

  it("adds a suffix when the derived slug is taken", async () => {
    const { repository, takenSlugs } = fakeRepository();
    takenSlugs.add("acme");
    const service = createOrganizationService({ repository, randomSuffix: () => "x1y2z3" });

    expect((await service.createOrganization(actor, { name: "Acme" })).slug).toBe("acme-x1y2z3");
  });

  it("rejects an explicitly requested slug that is taken", async () => {
    const { repository, takenSlugs } = fakeRepository();
    takenSlugs.add("acme");
    const service = createOrganizationService({ repository });

    await expect(
      service.createOrganization(actor, { name: "Acme", slug: "acme" }),
    ).rejects.toMatchObject({ code: "CONFLICT" });
  });
});

describe("requireAccess", () => {
  it("returns access for active members", async () => {
    const { repository } = fakeRepository({ memberships: { [`${ORG_ID}:user-1`]: "MANAGER" } });
    const service = createOrganizationService({ repository });

    await expect(service.requireAccess(actor, ORG_ID, "campaign.create")).resolves.toEqual({
      organizationId: ORG_ID,
      userId: "user-1",
      role: "MANAGER",
    });
  });

  it("hides organizations the actor does not belong to", async () => {
    const service = createOrganizationService({ repository: fakeRepository().repository });
    await expect(service.requireAccess(actor, ORG_ID)).rejects.toMatchObject({
      code: "RESOURCE_NOT_FOUND",
    });
  });

  it("treats malformed ids as not found without querying", async () => {
    const service = createOrganizationService({ repository: fakeRepository().repository });
    await expect(service.requireAccess(actor, "' OR 1=1 --")).rejects.toMatchObject({
      code: "RESOURCE_NOT_FOUND",
    });
  });

  it("forbids members lacking the permission", async () => {
    const { repository } = fakeRepository({ memberships: { [`${ORG_ID}:user-1`]: "MEMBER" } });
    const service = createOrganizationService({ repository });
    await expect(service.requireAccess(actor, ORG_ID, "members.invite")).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
  });
});
