import "server-only";

import { Prisma, type PrismaClient } from "@adnova/database";
import { ConflictError } from "@adnova/shared";

import type { OrganizationRepository } from "../application/ports";
import type { OrganizationSummary } from "../domain/organization";

export class PrismaOrganizationRepository implements OrganizationRepository {
  constructor(private readonly db: PrismaClient) {}

  async findActiveMembershipRole(
    organizationId: string,
    userId: string,
  ): ReturnType<OrganizationRepository["findActiveMembershipRole"]> {
    const membership = await this.db.membership.findFirst({
      where: {
        organizationId,
        userId,
        status: "ACTIVE",
        organization: { status: "ACTIVE" },
      },
      select: { role: true },
    });
    return membership?.role ?? null;
  }

  async listActiveForUser(userId: string): Promise<OrganizationSummary[]> {
    const memberships = await this.db.membership.findMany({
      where: { userId, status: "ACTIVE", organization: { status: "ACTIVE" } },
      select: { role: true, organization: { select: { id: true, name: true, slug: true } } },
      orderBy: { organization: { name: "asc" } },
    });
    return memberships.map(({ role, organization }) => ({ ...organization, role }));
  }

  async isSlugTaken(slug: string): Promise<boolean> {
    const existing = await this.db.organization.findUnique({
      where: { slug },
      select: { id: true },
    });
    return existing !== null;
  }

  async createWithOwner(
    input: Parameters<OrganizationRepository["createWithOwner"]>[0],
  ): ReturnType<OrganizationRepository["createWithOwner"]> {
    try {
      const organization = await this.db.organization.create({
        data: {
          name: input.name,
          slug: input.slug,
          memberships: { create: { userId: input.ownerId, role: "OWNER" } },
          workspaces: { create: input.defaultWorkspace },
        },
        select: { id: true, name: true, slug: true },
      });
      return { ...organization, role: "OWNER" as const };
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
        throw new ConflictError("This organization URL is already taken", { cause: error });
      }
      throw error;
    }
  }
}
