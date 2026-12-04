import type { OrganizationRole } from "@adnova/permissions";
import { NotFoundError, type Actor } from "@adnova/shared";
import { idSchema } from "@adnova/validation";

import {
  MANAGE_ROLES_PERMISSION,
  REMOVE_PERMISSION,
  assertNoViolation,
  leaveViolation,
  removalViolation,
  roleChangeViolation,
} from "../domain/member-management";
import type { MemberSummary } from "../domain/organization";

import type { OrganizationService } from "./organization-service";
import type { LockedMemberships, MemberRepository } from "./ports";
import type { ChangeMemberRoleInput } from "./schemas";

export interface MemberServiceDeps {
  readonly repository: MemberRepository;
  readonly organizations: OrganizationService;
}

export interface ChangedMemberRole {
  readonly member: MemberSummary;
  readonly previousRole: OrganizationRole;
}

export interface RemovedMember {
  readonly userId: string;
  readonly role: OrganizationRole;
}

export interface MemberService {
  /**
   * Requires `members.manage_roles`. 403 for rank violations; 409 for raising your own role and
   * for demoting the last owner.
   */
  changeMemberRole(
    actor: Actor,
    organizationId: string,
    userId: string,
    input: ChangeMemberRoleInput,
  ): Promise<ChangedMemberRole>;
  /**
   * Requires `members.remove`. 403 for rank violations; 409 for removing yourself (leave instead)
   * and for the last owner.
   */
  removeMember(actor: Actor, organizationId: string, userId: string): Promise<RemovedMember>;
  /** Any member may leave, except the last owner (409). */
  leaveOrganization(actor: Actor, organizationId: string): Promise<RemovedMember>;
}

const MEMBER_NOT_FOUND = "Member not found";

/**
 * The actor's membership, re-read under the lock: a concurrent change may have demoted or
 * removed them since `requireAccess` ran.
 */
async function lockedActor(memberships: LockedMemberships, actor: Actor): Promise<MemberSummary> {
  const self = await memberships.findMember(actor.userId);
  if (self?.status !== "ACTIVE") throw new NotFoundError("Organization not found");
  return self;
}

async function lockedTarget(
  memberships: LockedMemberships,
  self: MemberSummary,
  userId: string,
): Promise<MemberSummary> {
  if (userId === self.userId) return self;
  const target = await memberships.findMember(userId);
  if (target === null) throw new NotFoundError(MEMBER_NOT_FOUND);
  return target;
}

export function createMemberService(deps: MemberServiceDeps): MemberService {
  const { repository, organizations } = deps;

  return {
    async changeMemberRole(actor, organizationId, userId, input) {
      await organizations.requireAccess(actor, organizationId, MANAGE_ROLES_PERMISSION);
      if (!idSchema.safeParse(userId).success) throw new NotFoundError(MEMBER_NOT_FOUND);

      return repository.withLockedMemberships(organizationId, async (memberships) => {
        const self = await lockedActor(memberships, actor);
        const target = await lockedTarget(memberships, self, userId);
        const activeOwnerCount = await memberships.countActiveOwners();
        assertNoViolation(
          roleChangeViolation({ actor: self, target, activeOwnerCount }, input.role),
        );
        if (target.role === input.role) return { member: target, previousRole: target.role };
        const member = await memberships.updateRole(target.userId, input.role);
        return { member, previousRole: target.role };
      });
    },

    async removeMember(actor, organizationId, userId) {
      await organizations.requireAccess(actor, organizationId, REMOVE_PERMISSION);
      if (!idSchema.safeParse(userId).success) throw new NotFoundError(MEMBER_NOT_FOUND);

      return repository.withLockedMemberships(organizationId, async (memberships) => {
        const self = await lockedActor(memberships, actor);
        const target = await lockedTarget(memberships, self, userId);
        const activeOwnerCount = await memberships.countActiveOwners();
        assertNoViolation(removalViolation({ actor: self, target, activeOwnerCount }));
        await memberships.remove(target.userId);
        return { userId: target.userId, role: target.role };
      });
    },

    async leaveOrganization(actor, organizationId) {
      await organizations.requireAccess(actor, organizationId);

      return repository.withLockedMemberships(organizationId, async (memberships) => {
        const self = await lockedActor(memberships, actor);
        assertNoViolation(leaveViolation(self, await memberships.countActiveOwners()));
        await memberships.remove(self.userId);
        return { userId: self.userId, role: self.role };
      });
    },
  };
}
