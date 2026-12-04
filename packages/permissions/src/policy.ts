import type { Permission } from "./catalogue";
import { ROLE_PERMISSIONS, roleRank, type OrganizationRole } from "./roles";

export function hasPermission(role: OrganizationRole, permission: Permission): boolean {
  return ROLE_PERMISSIONS[role].has(permission);
}

export function hasAllPermissions(
  role: OrganizationRole,
  permissions: readonly Permission[],
): boolean {
  return permissions.every((permission) => hasPermission(role, permission));
}

export function permissionsFor(role: OrganizationRole): readonly Permission[] {
  return [...ROLE_PERMISSIONS[role]];
}

/**
 * Whether `actor` may change or remove a member currently holding `target`,
 * optionally moving them to `nextRole`.
 *
 * Rules:
 *  - Requires `members.manage_roles`.
 *  - Nobody may modify a member of equal or higher rank, except owners managing admins and below.
 *  - Nobody may grant a role higher than their own.
 *  - The OWNER role is never granted or removed here: ownership transfer is a
 *    separate, explicitly confirmed operation.
 */
export function canManageMember(
  actor: OrganizationRole,
  target: OrganizationRole,
  nextRole?: OrganizationRole,
): boolean {
  if (!hasPermission(actor, "members.manage_roles")) return false;
  if (target === "OWNER" || nextRole === "OWNER") return false;
  if (roleRank(target) >= roleRank(actor)) return false;
  if (nextRole !== undefined && roleRank(nextRole) >= roleRank(actor) && actor !== "OWNER") {
    return false;
  }
  return true;
}
