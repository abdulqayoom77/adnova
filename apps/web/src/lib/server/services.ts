import "server-only";

import {
  PrismaOrganizationRepository,
  createOrganizationService,
  type OrganizationService,
} from "@/modules/organizations";
import {
  PrismaWorkspaceRepository,
  createWorkspaceService,
  type WorkspaceService,
} from "@/modules/workspaces";

import { getDb } from "./db";

/**
 * Composition root: the one place infrastructure adapters are wired into
 * application services. Route handlers and pages ask for services here; tests
 * construct services directly with fakes or a test database.
 */
let organizations: OrganizationService | undefined;
let workspaces: WorkspaceService | undefined;

export function getOrganizationService(): OrganizationService {
  organizations ??= createOrganizationService({
    repository: new PrismaOrganizationRepository(getDb()),
  });
  return organizations;
}

export function getWorkspaceService(): WorkspaceService {
  workspaces ??= createWorkspaceService({
    repository: new PrismaWorkspaceRepository(getDb()),
    organizations: getOrganizationService(),
  });
  return workspaces;
}
