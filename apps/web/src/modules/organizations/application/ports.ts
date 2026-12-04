import type { OrganizationRole } from "@adnova/permissions";

import type { InvitationForAcceptance, InvitationSummary } from "../domain/invitation";
import type { MemberSummary, OrganizationSummary } from "../domain/organization";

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

export interface Page<T> {
  readonly items: T[];
  readonly total: number;
}

/**
 * Persistence port for invitations and the team view. Every method except the by-token ones is
 * scoped by `organizationId`. The token hash is the capability for accepting, so it is looked up
 * globally (like a session token).
 */
export interface InvitationRepository {
  /** Whether an ACTIVE or SUSPENDED membership exists for a user with this (normalized) email. */
  hasMemberWithEmail(organizationId: string, email: string): Promise<boolean>;
  /** Whether a PENDING invitation (expired or not) exists for this email. */
  hasPendingInvitation(organizationId: string, email: string): Promise<boolean>;
  create(input: {
    organizationId: string;
    email: string;
    role: OrganizationRole;
    tokenHash: string;
    expiresAt: Date;
    invitedById: string;
  }): Promise<{ invitation: InvitationSummary; organizationName: string }>;
  /**
   * Replaces the token hash and expiry of a PENDING invitation, which invalidates the old link.
   * Returns null if no PENDING invitation with that id exists in the organization.
   */
  reissue(input: {
    organizationId: string;
    invitationId: string;
    tokenHash: string;
    expiresAt: Date;
  }): Promise<{ invitation: InvitationSummary; organizationName: string } | null>;
  findPendingById(organizationId: string, invitationId: string): Promise<InvitationSummary | null>;
  findByTokenHash(tokenHash: string): Promise<InvitationForAcceptance | null>;
  /**
   * Atomically marks the invitation ACCEPTED (only if it is still PENDING, unexpired and has this
   * token hash) and creates the membership. Returns false if the invitation was no longer
   * acceptable (used concurrently or re-issued). Throws `ConflictError` if the user already has a
   * membership in the organization.
   */
  accept(input: {
    invitationId: string;
    tokenHash: string;
    userId: string;
    acceptedAt: Date;
  }): Promise<boolean>;
  listPending(
    organizationId: string,
    page: { skip: number; take: number },
  ): Promise<Page<InvitationSummary>>;
  listMembers(
    organizationId: string,
    page: { skip: number; take: number },
  ): Promise<Page<MemberSummary>>;
  /** ACTIVE owners of the organization (for the team page's last-owner hints). */
  countActiveOwners(organizationId: string): Promise<number>;
}

/**
 * Reads and writes one organization's memberships inside a transaction that holds that
 * organization's membership lock. Every method is scoped to that organization.
 */
export interface LockedMemberships {
  /** The membership of `userId` in this organization (any status), or null. */
  findMember(userId: string): Promise<MemberSummary | null>;
  countActiveOwners(): Promise<number>;
  updateRole(userId: string, role: OrganizationRole): Promise<MemberSummary>;
  remove(userId: string): Promise<void>;
}

/** Persistence port for member management (role changes, removal, leaving). */
export interface MemberRepository {
  /**
   * Runs `work` in one transaction that first locks the organization, so membership changes in
   * the same organization run one at a time and each sees the others' results. That is what
   * keeps "at least one owner" true under concurrent demotions and removals. If `work` throws,
   * nothing is written.
   */
  withLockedMemberships<T>(
    organizationId: string,
    work: (memberships: LockedMemberships) => Promise<T>,
  ): Promise<T>;
}
