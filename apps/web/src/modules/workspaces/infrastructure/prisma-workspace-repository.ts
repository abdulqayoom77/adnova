import "server-only";

import { Prisma, type PrismaClient } from "@adnova/database";
import { ConflictError } from "@adnova/shared";

import type { CreateWorkspaceInput } from "../application/schemas";
import type { WorkspaceRepository } from "../application/workspace-service";
import type { WorkspaceSummary } from "../domain/workspace";

const workspaceSelect = {
  id: true,
  organizationId: true,
  name: true,
  slug: true,
  status: true,
} as const satisfies Prisma.WorkspaceSelect;

export class PrismaWorkspaceRepository implements WorkspaceRepository {
  constructor(private readonly db: PrismaClient) {}

  listByOrganization(organizationId: string): Promise<WorkspaceSummary[]> {
    return this.db.workspace.findMany({
      where: { organizationId, status: "ACTIVE" },
      select: workspaceSelect,
      orderBy: { name: "asc" },
    });
  }

  findInOrganization(
    organizationId: string,
    workspaceId: string,
  ): ReturnType<WorkspaceRepository["findInOrganization"]> {
    // Scoping by organizationId means a workspace id from another tenant simply isn't found.
    return this.db.workspace.findFirst({
      where: { id: workspaceId, organizationId },
      select: workspaceSelect,
    });
  }

  async create(organizationId: string, input: CreateWorkspaceInput): Promise<WorkspaceSummary> {
    try {
      return await this.db.workspace.create({
        data: { organizationId, name: input.name, slug: input.slug },
        select: workspaceSelect,
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
        throw new ConflictError("A workspace with this URL already exists", { cause: error });
      }
      throw error;
    }
  }
}
