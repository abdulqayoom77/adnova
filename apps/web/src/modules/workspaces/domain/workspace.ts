export type WorkspaceStatus = "ACTIVE" | "ARCHIVED";

export interface WorkspaceSummary {
  readonly id: string;
  readonly organizationId: string;
  readonly name: string;
  readonly slug: string;
  readonly status: WorkspaceStatus;
}
