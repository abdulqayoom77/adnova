import { PERMISSIONS, type Permission } from "./catalogue";

/**
 * Organization-level roles. Must stay in sync with the `OrganizationRole`
 * Prisma enum (verified by an integration test in apps/web).
 */
export const ORGANIZATION_ROLES = ["OWNER", "ADMIN", "MANAGER", "MEMBER"] as const;
export type OrganizationRole = (typeof ORGANIZATION_ROLES)[number];

/** Higher rank = more authority. Used for "may this actor manage that member?" decisions. */
const ROLE_RANK: Readonly<Record<OrganizationRole, number>> = {
  OWNER: 40,
  ADMIN: 30,
  MANAGER: 20,
  MEMBER: 10,
};

const MEMBER_PERMISSIONS: readonly Permission[] = [
  "organization.read",
  "members.read",
  "workspace.read",
  "brand.read",
  "campaign.read",
  "research.read",
  "research.create",
  "task.read",
  "task.update",
  "asset.read",
  "asset.upload",
  "review.comment",
  "analytics.read",
];

const MANAGER_PERMISSIONS: readonly Permission[] = [
  ...MEMBER_PERMISSIONS,
  "brand.create",
  "brand.update",
  "campaign.create",
  "campaign.update",
  "campaign.delete",
  "research.update",
  "research.delete",
  "ai.analyze",
  "ai.generate_script",
  "ai.generate_brief",
  "task.create",
  "task.assign",
  "task.delete",
  "asset.update",
  "asset.delete",
  "review.create",
  "review.approve",
  "review.request_changes",
  "analytics.import",
];

const ADMIN_PERMISSIONS: readonly Permission[] = PERMISSIONS.filter(
  (permission) => permission !== "organization.delete" && permission !== "billing.manage",
);

/**
 * Default organization-level policy. Settings the PRD marks "configurable"
 * (e.g. admins managing billing) start disabled and will become per-organization
 * overrides when that feature is built.
 */
export const ROLE_PERMISSIONS: Readonly<Record<OrganizationRole, ReadonlySet<Permission>>> = {
  OWNER: new Set(PERMISSIONS),
  ADMIN: new Set(ADMIN_PERMISSIONS),
  MANAGER: new Set(MANAGER_PERMISSIONS),
  MEMBER: new Set(MEMBER_PERMISSIONS),
};

export function isOrganizationRole(value: string): value is OrganizationRole {
  return (ORGANIZATION_ROLES as readonly string[]).includes(value);
}

export function roleRank(role: OrganizationRole): number {
  return ROLE_RANK[role];
}
