import { hasPermission, type OrganizationRole, type Permission } from "@adnova/permissions";

/*
 * Organizations domain: pure types and rules. No framework, database or I/O imports.
 */

export interface OrganizationSummary {
  readonly id: string;
  readonly name: string;
  readonly slug: string;
  readonly role: OrganizationRole;
}

/** Proof that a user holds an active membership in an active organization. */
export interface OrganizationAccess {
  readonly organizationId: string;
  readonly userId: string;
  readonly role: OrganizationRole;
}

export const DEFAULT_WORKSPACE = { name: "Main workspace", slug: "main" } as const;

const MAX_SLUG_LENGTH = 48;

/** "Acme Studio™ — EU" → "acme-studio-eu". Returns "" if nothing usable remains. */
export function slugifyOrganizationName(name: string): string {
  return name
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, MAX_SLUG_LENGTH)
    .replace(/-+$/g, "");
}

/** Appends a short suffix while respecting the maximum slug length. */
export function withSlugSuffix(slug: string, suffix: string): string {
  const base = slug.slice(0, MAX_SLUG_LENGTH - suffix.length - 1).replace(/-+$/g, "");
  return `${base}-${suffix}`;
}

export function canPerform(access: OrganizationAccess, permission: Permission): boolean {
  return hasPermission(access.role, permission);
}

/** A member as shown on the team page. */
export interface MemberSummary {
  readonly userId: string;
  readonly name: string;
  readonly email: string;
  readonly role: OrganizationRole;
  readonly status: "ACTIVE" | "SUSPENDED";
}
