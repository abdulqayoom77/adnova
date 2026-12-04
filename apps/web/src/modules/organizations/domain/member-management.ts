import {
  canManageMember,
  canRemoveMember,
  hasPermission,
  roleRank,
  type OrganizationRole,
} from "@adnova/permissions";
import { ConflictError, ForbiddenError, type AppError } from "@adnova/shared";

import type { MemberSummary } from "./organization";

/*
 * Member management rules: changing roles, removing members and leaving. Pure: callers load a
 * fresh snapshot (inside the transaction that holds the organization's membership lock) and
 * ask whether the change is allowed.
 */

/** Roles that can be assigned to a member. OWNER is never granted here (no ownership transfer). */
export const ASSIGNABLE_ROLES = [
  "ADMIN",
  "MANAGER",
  "MEMBER",
] as const satisfies readonly OrganizationRole[];
export type AssignableRole = (typeof ASSIGNABLE_ROLES)[number];

export const MANAGE_ROLES_PERMISSION = "members.manage_roles";
export const REMOVE_PERMISSION = "members.remove";

/** The part of a membership the rules look at. */
export interface MemberState {
  readonly userId: string;
  readonly role: OrganizationRole;
  readonly status: MemberSummary["status"];
}

/** Everything a decision needs, read in one transaction. */
export interface MemberChangeContext {
  /** The acting user's current membership. */
  readonly actor: MemberState;
  /** The member being changed (the actor themselves when leaving). */
  readonly target: MemberState;
  /** ACTIVE owners in the organization, including the target if it is one. */
  readonly activeOwnerCount: number;
}

export type MemberChangeViolation =
  "forbidden" | "rank" | "self-promotion" | "self-removal" | "last-owner";

export const LAST_OWNER_MESSAGE =
  "An organization must keep at least one owner. The last owner cannot be demoted, removed or leave.";

const VIOLATION_MESSAGES: Readonly<Record<Exclude<MemberChangeViolation, "forbidden">, string>> = {
  rank: "You can only manage members ranked below you, and only assign roles below your own.",
  "self-promotion": "You cannot raise your own role.",
  "self-removal": "To remove yourself, leave the organization instead.",
  "last-owner": LAST_OWNER_MESSAGE,
};

function removesLastOwner(target: MemberState, activeOwnerCount: number): boolean {
  return target.role === "OWNER" && target.status === "ACTIVE" && activeOwnerCount <= 1;
}

/** Why the actor may not move the target to `nextRole`, or null if they may. */
export function roleChangeViolation(
  context: MemberChangeContext,
  nextRole: AssignableRole,
): MemberChangeViolation | null {
  const { actor, target, activeOwnerCount } = context;
  if (!hasPermission(actor.role, MANAGE_ROLES_PERMISSION)) return "forbidden";
  if (nextRole === target.role) return null;
  if (actor.userId === target.userId) {
    if (roleRank(nextRole) >= roleRank(target.role)) return "self-promotion";
  } else if (!canManageMember(actor.role, target.role, nextRole)) {
    return "rank";
  }
  return removesLastOwner(target, activeOwnerCount) ? "last-owner" : null;
}

/** Why the actor may not remove the target, or null if they may. */
export function removalViolation(context: MemberChangeContext): MemberChangeViolation | null {
  const { actor, target, activeOwnerCount } = context;
  if (!hasPermission(actor.role, REMOVE_PERMISSION)) return "forbidden";
  if (actor.userId === target.userId) return "self-removal";
  if (!canRemoveMember(actor.role, target.role)) return "rank";
  return removesLastOwner(target, activeOwnerCount) ? "last-owner" : null;
}

/** Why the member may not leave, or null if they may. Any member may leave except the last owner. */
export function leaveViolation(
  member: MemberState,
  activeOwnerCount: number,
): MemberChangeViolation | null {
  return removesLastOwner(member, activeOwnerCount) ? "last-owner" : null;
}

/**
 * 403 for a missing permission and for rank violations (authorization, as for invitations);
 * 409 for self-change and last-owner violations (the request conflicts with the current state).
 */
export function violationError(violation: MemberChangeViolation): AppError {
  switch (violation) {
    case "forbidden":
      return new ForbiddenError();
    case "rank":
      return new ForbiddenError(VIOLATION_MESSAGES.rank);
    case "self-promotion":
    case "self-removal":
    case "last-owner":
      return new ConflictError(VIOLATION_MESSAGES[violation]);
  }
}

export function assertNoViolation(violation: MemberChangeViolation | null): void {
  if (violation !== null) throw violationError(violation);
}

/** Roles the actor could move the target to right now; empty when the role cannot be changed. */
export function assignableRolesFor(context: MemberChangeContext): AssignableRole[] {
  return ASSIGNABLE_ROLES.filter(
    (role) => role !== context.target.role && roleChangeViolation(context, role) === null,
  );
}
