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
 * Whether `actor` may change the role of a member currently holding `target`, optionally moving
 * them to `nextRole`.
 *
 * Rules:
 *  - Requires `members.manage_roles`.
 *  - The OWNER role is never granted here: ownership transfer is a separate, explicitly
 *    confirmed operation.
 *  - Owners may manage anyone, including other owners. The caller must still make sure the
 *    organization keeps at least one owner, which needs the current owner count.
 *  - Everyone else may only manage members ranked below them, and only assign roles below
 *    their own.
 */
export function canManageMember(
  actor: OrganizationRole,
  target: OrganizationRole,
  nextRole?: OrganizationRole,
): boolean {
  if (!hasPermission(actor, "members.manage_roles")) return false;
  if (nextRole === "OWNER") return false;
  if (actor === "OWNER") return true;
  if (roleRank(target) >= roleRank(actor)) return false;
  return nextRole === undefined || roleRank(nextRole) < roleRank(actor);
}

/**
 * Whether `actor` may remove a member currently holding `target` from the organization.
 *
 * Requires `members.remove`. Owners may remove anyone (the caller keeps at least one owner);
 * everyone else only members ranked below them.
 */
export function canRemoveMember(actor: OrganizationRole, target: OrganizationRole): boolean {
  if (!hasPermission(actor, "members.remove")) return false;
  if (actor === "OWNER") return true;
  return roleRank(target) < roleRank(actor);
}
