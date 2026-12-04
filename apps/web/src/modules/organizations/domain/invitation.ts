import {
  hasPermission,
  roleRank,
  type OrganizationRole,
  type Permission,
} from "@adnova/permissions";
import { ConflictError, ForbiddenError, NotFoundError } from "@adnova/shared";

/*
 * Invitations domain: pure rules for copy-link invitations (ADR 0007).
 * The raw token exists only in the inviter's API response and in the link; the database stores
 * its SHA-256 hash.
 */

/** Default lifetime of an invitation link. */
export const INVITATION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

/** 32 random bytes → 43 base64url characters (256 bits of entropy). */
const TOKEN_BYTES = 32;
export const INVITATION_TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;

export const INVITE_PERMISSION: Permission = "members.invite";

/** Roles an invitation can grant. Ownership is never granted by invitation. */
export const INVITABLE_ROLES = ["ADMIN", "MANAGER", "MEMBER"] as const;
export type InvitableRole = (typeof INVITABLE_ROLES)[number];

export type InvitationStatus = "PENDING" | "ACCEPTED" | "REVOKED";

export interface InvitationSummary {
  readonly id: string;
  readonly email: string;
  readonly role: OrganizationRole;
  readonly status: InvitationStatus;
  readonly expiresAt: Date;
  readonly createdAt: Date;
}

/** What `accept` needs to decide, found by token hash. */
export interface InvitationForAcceptance {
  readonly id: string;
  readonly organizationId: string;
  readonly organizationName: string;
  readonly isOrganizationActive: boolean;
  readonly email: string;
  readonly role: OrganizationRole;
  readonly status: InvitationStatus;
  readonly expiresAt: Date;
}

/** The signed-in user accepting an invitation, from the verified session. */
export interface InvitationAcceptor {
  readonly userId: string;
  readonly email: string;
  readonly emailVerified: boolean;
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function invitationExpiry(now: Date): Date {
  return new Date(now.getTime() + INVITATION_TTL_MS);
}

export function isInvitationExpired(invitation: { expiresAt: Date }, now: Date): boolean {
  return invitation.expiresAt.getTime() <= now.getTime();
}

/**
 * Whether `actorRole` may invite (or re-issue an invitation) at `role`.
 * Requires `members.invite`; nobody grants a role equal to or above their own, except owners
 * inviting admins. Mirrors `canManageMember` for role changes.
 */
export function canInviteWithRole(actorRole: OrganizationRole, role: OrganizationRole): boolean {
  if (!hasPermission(actorRole, INVITE_PERMISSION)) return false;
  if (role === "OWNER") return false;
  return actorRole === "OWNER" || roleRank(role) < roleRank(actorRole);
}

/** The roles `actorRole` may invite with, for the invite form. */
export function invitableRolesFor(actorRole: OrganizationRole): InvitableRole[] {
  return INVITABLE_ROLES.filter((role) => canInviteWithRole(actorRole, role));
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/** A new random link token. Uses the Web Crypto CSPRNG available in every runtime. */
export function generateInvitationToken(): string {
  return toBase64Url(crypto.getRandomValues(new Uint8Array(TOKEN_BYTES)));
}

/**
 * SHA-256 (hex) of a link token. Tokens carry 256 bits of entropy, so an unsalted fast hash is
 * sufficient: a leaked hash cannot be reversed or brute-forced into a working link.
 */
export async function hashInvitationToken(token: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

export const PENDING_INVITATION_EXISTS_MESSAGE =
  "An invitation for this email address is already pending. Re-issue its link instead.";

export const INVALID_INVITATION_MESSAGE =
  "This invitation link is invalid, has already been used or has been replaced by a newer link.";

/**
 * Throws unless `acceptor` may accept `invitation` now:
 *  - unknown, used (single use), revoked, or for an inactive organization → NOT_FOUND;
 *  - expired → CONFLICT;
 *  - bound to another email address → FORBIDDEN;
 *  - email not verified, when verification is required → FORBIDDEN.
 */
export function assertInvitationAcceptable(
  invitation: InvitationForAcceptance | null,
  acceptor: InvitationAcceptor,
  options: { readonly now: Date; readonly requireVerifiedEmail: boolean },
): asserts invitation is InvitationForAcceptance {
  if (invitation?.status !== "PENDING" || !invitation.isOrganizationActive) {
    throw new NotFoundError(INVALID_INVITATION_MESSAGE);
  }
  if (isInvitationExpired(invitation, options.now)) {
    throw new ConflictError(
      "This invitation link has expired. Ask the person who invited you for a new link.",
    );
  }
  if (normalizeEmail(acceptor.email) !== normalizeEmail(invitation.email)) {
    throw new ForbiddenError(
      "This invitation was sent to a different email address. Sign in with that address to accept it.",
    );
  }
  if (options.requireVerifiedEmail && !acceptor.emailVerified) {
    throw new ForbiddenError("Verify your email address before accepting this invitation.");
  }
}

const ROLE_LABELS: Readonly<Record<OrganizationRole, string>> = {
  OWNER: "Owner",
  ADMIN: "Admin",
  MANAGER: "Manager",
  MEMBER: "Member",
};

export function roleLabel(role: OrganizationRole): string {
  return ROLE_LABELS[role];
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export interface InvitationEmailInput {
  readonly to: string;
  readonly organizationName: string;
  readonly role: OrganizationRole;
  readonly inviteUrl: string;
  readonly expiresAt: Date;
}

export interface RenderedEmail {
  readonly to: string;
  readonly subject: string;
  readonly text: string;
  readonly html: string;
  readonly tag: string;
}

/** Plain-text and HTML invitation email. Organization names are user input, so HTML is escaped. */
export function renderInvitationEmail(input: InvitationEmailInput): RenderedEmail {
  const role = roleLabel(input.role);
  const expires = input.expiresAt.toUTCString();
  const subject = `You're invited to join ${input.organizationName} on ADNOVA`;
  const text = [
    `You have been invited to join ${input.organizationName} on ADNOVA as ${role}.`,
    "",
    `Accept the invitation: ${input.inviteUrl}`,
    "",
    `The link expires on ${expires} and works once, for this email address only.`,
    "If you were not expecting this invitation, you can ignore this email.",
  ].join("\n");
  const name = escapeHtml(input.organizationName);
  const url = escapeHtml(input.inviteUrl);
  const html = [
    "<!doctype html>",
    '<html lang="en"><body style="font-family:system-ui,sans-serif;line-height:1.5">',
    `<p>You have been invited to join <strong>${name}</strong> on ADNOVA as ${role}.</p>`,
    `<p><a href="${url}">Accept the invitation</a></p>`,
    `<p>The link expires on ${escapeHtml(expires)} and works once, for this email address only.</p>`,
    "<p>If you were not expecting this invitation, you can ignore this email.</p>",
    "</body></html>",
  ].join("\n");
  return { to: input.to, subject, text, html, tag: "organization-invitation" };
}
