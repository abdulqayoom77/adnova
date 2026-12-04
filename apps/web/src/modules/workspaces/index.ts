/** Public interface of the workspaces module. */
export type { WorkspaceStatus, WorkspaceSummary } from "./domain/workspace";
export {
  createWorkspaceService,
  type WorkspaceRepository,
  type WorkspaceService,
  type WorkspaceServiceDeps,
} from "./application/workspace-service";
export { createWorkspaceInputSchema, type CreateWorkspaceInput } from "./application/schemas";
export { PrismaWorkspaceRepository } from "./infrastructure/prisma-workspace-repository";
