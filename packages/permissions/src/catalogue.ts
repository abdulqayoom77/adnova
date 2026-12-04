/**
 * The complete permission catalogue. Application code checks *permissions*,
 * never role names, so roles can evolve without touching call sites.
 */
export const PERMISSIONS = [
  "organization.read",
  "organization.update",
  "organization.delete",

  "members.read",
  "members.invite",
  "members.remove",
  "members.manage_roles",

  "workspace.read",
  "workspace.create",
  "workspace.update",
  "workspace.archive",

  "brand.read",
  "brand.create",
  "brand.update",
  "brand.delete",

  "campaign.read",
  "campaign.create",
  "campaign.update",
  "campaign.delete",

  "research.read",
  "research.create",
  "research.update",
  "research.delete",

  "ai.analyze",
  "ai.generate_script",
  "ai.generate_brief",

  "task.read",
  "task.create",
  "task.update",
  "task.assign",
  "task.delete",

  "asset.read",
  "asset.upload",
  "asset.update",
  "asset.delete",

  "review.create",
  "review.comment",
  "review.approve",
  "review.request_changes",

  "analytics.read",
  "analytics.import",

  "integration.manage",
  "billing.manage",
  "audit.read",
] as const;

export type Permission = (typeof PERMISSIONS)[number];

const permissionSet: ReadonlySet<string> = new Set(PERMISSIONS);

export function isPermission(value: string): value is Permission {
  return permissionSet.has(value);
}
