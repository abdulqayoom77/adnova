import type { OrganizationRole } from "@adnova/permissions";

import type { OrganizationSummary } from "../domain/organization";

/**
 * Persistence port for the organizations module. Implemented by
 * infrastructure/prisma-organization-repository.ts and by in-memory fakes in tests.
 */
export interface OrganizationRepository {
  /** Returns the role only if BOTH the membership and the organization are active. */
  findActiveMembershipRole(
    organizationId: string,
    userId: string,
  ): Promise<OrganizationRole | null>;
  listActiveForUser(userId: string): Promise<OrganizationSummary[]>;
  isSlugTaken(slug: string): Promise<boolean>;
  /**
   * Atomically creates the organization, the owner's membership and a default workspace.
   * Throws `ConflictError` if the slug was taken concurrently.
   */
  createWithOwner(input: {
    name: string;
    slug: string;
    ownerId: string;
    defaultWorkspace: { name: string; slug: string };
  }): Promise<OrganizationSummary>;
}
