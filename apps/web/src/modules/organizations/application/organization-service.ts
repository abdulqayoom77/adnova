import type { Permission } from "@adnova/permissions";
import { ConflictError, ForbiddenError, NotFoundError, type Actor } from "@adnova/shared";
import { idSchema } from "@adnova/validation";

import {
  DEFAULT_WORKSPACE,
  canPerform,
  slugifyOrganizationName,
  withSlugSuffix,
  type OrganizationAccess,
  type OrganizationSummary,
} from "../domain/organization";

import type { OrganizationRepository } from "./ports";
import type { CreateOrganizationInput } from "./schemas";

export interface OrganizationServiceDeps {
  readonly repository: OrganizationRepository;
  /** Injected for deterministic tests. */
  readonly randomSuffix?: () => string;
}

export interface OrganizationService {
  createOrganization(actor: Actor, input: CreateOrganizationInput): Promise<OrganizationSummary>;
  listMyOrganizations(actor: Actor): Promise<OrganizationSummary[]>;
  /**
   * The tenant-isolation gate. Every organization-scoped use case calls this first.
   *
   * - Not a member (or org/membership inactive, or malformed id) → `NotFoundError`,
   *   so callers cannot probe which organizations exist.
   * - Member without `permission` → `ForbiddenError`.
   */
  requireAccess(
    actor: Actor,
    organizationId: string,
    permission?: Permission,
  ): Promise<OrganizationAccess>;
}

const SLUG_ATTEMPTS = 5;

export function createOrganizationService(deps: OrganizationServiceDeps): OrganizationService {
  const { repository } = deps;
  const randomSuffix = deps.randomSuffix ?? (() => crypto.randomUUID().slice(0, 6));

  async function resolveSlug(input: CreateOrganizationInput): Promise<string> {
    if (input.slug !== undefined) {
      if (await repository.isSlugTaken(input.slug)) {
        throw new ConflictError("This organization URL is already taken");
      }
      return input.slug;
    }

    const base = slugifyOrganizationName(input.name);
    const candidates = [
      ...(base.length >= 2 ? [base] : []),
      ...Array.from({ length: SLUG_ATTEMPTS }, () =>
        withSlugSuffix(base.length >= 2 ? base : "org", randomSuffix()),
      ),
    ];
    for (const candidate of candidates) {
      if (!(await repository.isSlugTaken(candidate))) return candidate;
    }
    throw new ConflictError("Could not generate a unique organization URL; please choose one");
  }

  return {
    async createOrganization(actor, input) {
      const slug = await resolveSlug(input);
      return repository.createWithOwner({
        name: input.name,
        slug,
        ownerId: actor.userId,
        defaultWorkspace: DEFAULT_WORKSPACE,
      });
    },

    listMyOrganizations(actor) {
      return repository.listActiveForUser(actor.userId);
    },

    async requireAccess(actor, organizationId, permission) {
      if (!idSchema.safeParse(organizationId).success) {
        throw new NotFoundError("Organization not found");
      }
      const role = await repository.findActiveMembershipRole(organizationId, actor.userId);
      if (role === null) {
        throw new NotFoundError("Organization not found");
      }
      const access: OrganizationAccess = { organizationId, userId: actor.userId, role };
      if (permission !== undefined && !canPerform(access, permission)) {
        throw new ForbiddenError();
      }
      return access;
    },
  };
}
