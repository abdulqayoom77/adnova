import type { OrganizationRole } from "@adnova/permissions";
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  type Actor,
  type EmailDeliveryStatus,
  type EmailSender,
} from "@adnova/shared";
import { idSchema, type PaginationQuery, toSkipTake } from "@adnova/validation";

import {
  INVALID_INVITATION_MESSAGE,
  INVITE_PERMISSION,
  assertInvitationAcceptable,
  canInviteWithRole,
  generateInvitationToken,
  hashInvitationToken,
  invitableRolesFor,
  invitationExpiry,
  isInvitationExpired,
  renderInvitationEmail,
  type InvitableRole,
  type InvitationAcceptor,
  type InvitationSummary,
} from "../domain/invitation";
import { canPerform, type MemberSummary } from "../domain/organization";

import type { OrganizationService } from "./organization-service";
import type { InvitationRepository, Page } from "./ports";
import type { AcceptInvitationInput, CreateInvitationInput } from "./schemas";

export interface InvitationServiceDeps {
  readonly repository: InvitationRepository;
  readonly organizations: OrganizationService;
  readonly email: EmailSender;
  /** Builds the absolute accept link from the validated APP_URL; never from request headers. */
  readonly buildInviteUrl: (token: string) => string;
  /**
   * Whether accepting requires a verified email address. Tied to the auth module's
   * email-verification switch, so both turn on together (ADR 0007).
   */
  readonly requireVerifiedEmail: boolean;
  /** Injected for deterministic tests. */
  readonly now?: () => Date;
  readonly generateToken?: () => string;
}

/**
 * Returned to the inviter exactly once, on create or re-issue. `inviteUrl` contains the raw
 * token, which is never stored and cannot be fetched again.
 */
export interface IssuedInvitation {
  readonly invitation: InvitationSummary;
  readonly inviteUrl: string;
  readonly emailDelivery: EmailDeliveryStatus;
}

export interface AcceptedInvitation {
  readonly organizationId: string;
  readonly organizationName: string;
  readonly role: OrganizationRole;
}

export interface PendingInvitationView extends InvitationSummary {
  /** Computed with the service clock, so pages stay pure. */
  readonly isExpired: boolean;
}

export interface TeamView {
  readonly members: Page<MemberSummary>;
  readonly pendingInvitations: Page<PendingInvitationView>;
  /** Roles the actor may invite with; empty when the actor cannot invite. */
  readonly invitableRoles: InvitableRole[];
}

export interface InvitationService {
  createInvitation(
    actor: Actor,
    organizationId: string,
    input: CreateInvitationInput,
  ): Promise<IssuedInvitation>;
  /** Issues a new link for a pending invitation; the previous link stops working. */
  reissueInvitation(
    actor: Actor,
    organizationId: string,
    invitationId: string,
  ): Promise<IssuedInvitation>;
  acceptInvitation(
    acceptor: InvitationAcceptor,
    input: AcceptInvitationInput,
  ): Promise<AcceptedInvitation>;
  getTeam(
    actor: Actor,
    organizationId: string,
    query: Pick<PaginationQuery, "page" | "limit">,
  ): Promise<TeamView>;
}

export function createInvitationService(deps: InvitationServiceDeps): InvitationService {
  const { repository, organizations } = deps;
  const now = deps.now ?? (() => new Date());
  const generateToken = deps.generateToken ?? generateInvitationToken;

  async function deliver(
    issued: { invitation: InvitationSummary; organizationName: string },
    token: string,
  ): Promise<IssuedInvitation> {
    const inviteUrl = deps.buildInviteUrl(token);
    // Copy-link delivery always works; email is a best-effort extra when a provider is configured.
    const emailDelivery = await deps.email.send(
      renderInvitationEmail({
        to: issued.invitation.email,
        organizationName: issued.organizationName,
        role: issued.invitation.role,
        inviteUrl,
        expiresAt: issued.invitation.expiresAt,
      }),
    );
    return { invitation: issued.invitation, inviteUrl, emailDelivery };
  }

  return {
    async createInvitation(actor, organizationId, input) {
      const access = await organizations.requireAccess(actor, organizationId, INVITE_PERMISSION);
      if (!canInviteWithRole(access.role, input.role)) {
        throw new ForbiddenError("You cannot invite someone with this role");
      }
      if (await repository.hasMemberWithEmail(organizationId, input.email)) {
        throw new ConflictError("This person is already a member of the organization");
      }
      if (await repository.hasPendingInvitation(organizationId, input.email)) {
        throw new ConflictError(
          "An invitation for this email address is already pending. Re-issue its link instead.",
        );
      }

      const token = generateToken();
      const issued = await repository.create({
        organizationId,
        email: input.email,
        role: input.role,
        tokenHash: await hashInvitationToken(token),
        expiresAt: invitationExpiry(now()),
        invitedById: actor.userId,
      });
      return deliver(issued, token);
    },

    async reissueInvitation(actor, organizationId, invitationId) {
      const access = await organizations.requireAccess(actor, organizationId, INVITE_PERMISSION);
      if (!idSchema.safeParse(invitationId).success) {
        throw new NotFoundError("Invitation not found");
      }
      const existing = await repository.findPendingById(organizationId, invitationId);
      if (existing === null) throw new NotFoundError("Invitation not found");
      if (!canInviteWithRole(access.role, existing.role)) {
        throw new ForbiddenError("You cannot re-issue an invitation with this role");
      }

      const token = generateToken();
      const issued = await repository.reissue({
        organizationId,
        invitationId,
        tokenHash: await hashInvitationToken(token),
        expiresAt: invitationExpiry(now()),
      });
      if (issued === null) throw new NotFoundError("Invitation not found");
      return deliver(issued, token);
    },

    async acceptInvitation(acceptor, input) {
      const tokenHash = await hashInvitationToken(input.token);
      const invitation = await repository.findByTokenHash(tokenHash);
      const acceptedAt = now();
      assertInvitationAcceptable(invitation, acceptor, {
        now: acceptedAt,
        requireVerifiedEmail: deps.requireVerifiedEmail,
      });

      const accepted = await repository.accept({
        invitationId: invitation.id,
        tokenHash,
        userId: acceptor.userId,
        acceptedAt,
      });
      if (!accepted) throw new NotFoundError(INVALID_INVITATION_MESSAGE);
      return {
        organizationId: invitation.organizationId,
        organizationName: invitation.organizationName,
        role: invitation.role,
      };
    },

    async getTeam(actor, organizationId, query) {
      const access = await organizations.requireAccess(actor, organizationId, "members.read");
      const page = toSkipTake(query);
      const canInvite = canPerform(access, INVITE_PERMISSION);
      const [members, pending] = await Promise.all([
        repository.listMembers(organizationId, page),
        canInvite
          ? repository.listPending(organizationId, page)
          : Promise.resolve({ items: [], total: 0 }),
      ]);
      const current = now();
      return {
        members,
        pendingInvitations: {
          total: pending.total,
          items: pending.items.map((invitation) => ({
            ...invitation,
            isExpired: isInvitationExpired(invitation, current),
          })),
        },
        invitableRoles: canInvite ? invitableRolesFor(access.role) : [],
      };
    },
  };
}
