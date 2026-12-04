import { NotFoundError, type Actor } from "@adnova/shared";
import { idSchema } from "@adnova/validation";

import type { OrganizationService } from "@/modules/organizations";

import type { WorkspaceSummary } from "../domain/workspace";

import type { CreateWorkspaceInput } from "./schemas";

/** Every method is scoped by organizationId — there is deliberately no "find by id" alone. */
export interface WorkspaceRepository {
  listByOrganization(organizationId: string): Promise<WorkspaceSummary[]>;
  findInOrganization(organizationId: string, workspaceId: string): Promise<WorkspaceSummary | null>;
  /** Throws `ConflictError` when the slug already exists in the organization. */
  create(organizationId: string, input: CreateWorkspaceInput): Promise<WorkspaceSummary>;
}

export interface WorkspaceServiceDeps {
  readonly repository: WorkspaceRepository;
  /** Cross-module dependency through the organizations module's public interface. */
  readonly organizations: Pick<OrganizationService, "requireAccess">;
}

export interface WorkspaceService {
  listWorkspaces(actor: Actor, organizationId: string): Promise<WorkspaceSummary[]>;
  getWorkspace(
    actor: Actor,
    organizationId: string,
    workspaceId: string,
  ): Promise<WorkspaceSummary>;
  createWorkspace(
    actor: Actor,
    organizationId: string,
    input: CreateWorkspaceInput,
  ): Promise<WorkspaceSummary>;
}

export function createWorkspaceService(deps: WorkspaceServiceDeps): WorkspaceService {
  const { repository, organizations } = deps;

  return {
    async listWorkspaces(actor, organizationId) {
      await organizations.requireAccess(actor, organizationId, "workspace.read");
      return repository.listByOrganization(organizationId);
    },

    async getWorkspace(actor, organizationId, workspaceId) {
      await organizations.requireAccess(actor, organizationId, "workspace.read");
      const workspace = idSchema.safeParse(workspaceId).success
        ? await repository.findInOrganization(organizationId, workspaceId)
        : null;
      if (workspace === null) throw new NotFoundError("Workspace not found");
      return workspace;
    },

    async createWorkspace(actor, organizationId, input) {
      await organizations.requireAccess(actor, organizationId, "workspace.create");
      return repository.create(organizationId, input);
    },
  };
}
