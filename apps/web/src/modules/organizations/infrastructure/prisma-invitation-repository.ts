import "server-only";

import { Prisma, type PrismaClient } from "@adnova/database";
import { ConflictError } from "@adnova/shared";

import type { InvitationRepository, Page } from "../application/ports";
import {
  PENDING_INVITATION_EXISTS_MESSAGE,
  type InvitationForAcceptance,
  type InvitationSummary,
} from "../domain/invitation";
import type { MemberSummary } from "../domain/organization";

const invitationSummarySelect = {
  id: true,
  email: true,
  role: true,
  status: true,
  expiresAt: true,
  createdAt: true,
} satisfies Prisma.InvitationSelect;

export class PrismaInvitationRepository implements InvitationRepository {
  constructor(private readonly db: PrismaClient) {}

  async hasMemberWithEmail(organizationId: string, email: string): Promise<boolean> {
    const membership = await this.db.membership.findFirst({
      where: { organizationId, user: { email: { equals: email, mode: "insensitive" } } },
      select: { id: true },
    });
    return membership !== null;
  }

  async hasPendingInvitation(organizationId: string, email: string): Promise<boolean> {
    const invitation = await this.db.invitation.findFirst({
      where: { organizationId, email, status: "PENDING" },
      select: { id: true },
    });
    return invitation !== null;
  }

  async create(
    input: Parameters<InvitationRepository["create"]>[0],
  ): ReturnType<InvitationRepository["create"]> {
    try {
      const created = await this.db.invitation.create({
        data: input,
        select: { ...invitationSummarySelect, organization: { select: { name: true } } },
      });
      const { organization, ...invitation } = created;
      return { invitation, organizationName: organization.name };
    } catch (error) {
      // The partial unique index (organization_id, email) WHERE status = 'PENDING' is the
      // guarantee; the service's pre-check only gives the common case a fast, friendly answer.
      // A token-hash collision is the only other unique violation, and 256-bit tokens make it
      // practically impossible.
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
        throw new ConflictError(PENDING_INVITATION_EXISTS_MESSAGE, { cause: error });
      }
      throw error;
    }
  }

  async reissue(
    input: Parameters<InvitationRepository["reissue"]>[0],
  ): ReturnType<InvitationRepository["reissue"]> {
    return this.db.$transaction(async (tx) => {
      // Scoped by organization and status; replacing the hash invalidates the previous link.
      const { count } = await tx.invitation.updateMany({
        where: { id: input.invitationId, organizationId: input.organizationId, status: "PENDING" },
        data: { tokenHash: input.tokenHash, expiresAt: input.expiresAt },
      });
      if (count === 0) return null;
      const updated = await tx.invitation.findFirst({
        where: { id: input.invitationId, organizationId: input.organizationId },
        select: { ...invitationSummarySelect, organization: { select: { name: true } } },
      });
      if (updated === null) return null;
      const { organization, ...invitation } = updated;
      return { invitation, organizationName: organization.name };
    });
  }

  async findPendingById(
    organizationId: string,
    invitationId: string,
  ): Promise<InvitationSummary | null> {
    return this.db.invitation.findFirst({
      where: { id: invitationId, organizationId, status: "PENDING" },
      select: invitationSummarySelect,
    });
  }

  async findByTokenHash(tokenHash: string): Promise<InvitationForAcceptance | null> {
    const invitation = await this.db.invitation.findUnique({
      where: { tokenHash },
      select: {
        id: true,
        organizationId: true,
        email: true,
        role: true,
        status: true,
        expiresAt: true,
        organization: { select: { name: true, status: true } },
      },
    });
    if (invitation === null) return null;
    const { organization, ...rest } = invitation;
    return {
      ...rest,
      organizationName: organization.name,
      isOrganizationActive: organization.status === "ACTIVE",
    };
  }

  async accept(input: Parameters<InvitationRepository["accept"]>[0]): Promise<boolean> {
    try {
      return await this.db.$transaction(async (tx) => {
        // The conditional update is the single-use guard: of two concurrent accepts, only one
        // matches a PENDING row with this hash; the other sees count 0.
        const { count } = await tx.invitation.updateMany({
          where: {
            id: input.invitationId,
            tokenHash: input.tokenHash,
            status: "PENDING",
            expiresAt: { gt: input.acceptedAt },
          },
          data: {
            status: "ACCEPTED",
            acceptedAt: input.acceptedAt,
            acceptedById: input.userId,
          },
        });
        if (count === 0) return false;

        const invitation = await tx.invitation.findFirst({
          where: { id: input.invitationId, status: "ACCEPTED" },
          select: { organizationId: true, role: true },
        });
        if (invitation === null) return false;
        await tx.membership.create({
          data: {
            organizationId: invitation.organizationId,
            userId: input.userId,
            role: invitation.role,
          },
        });
        return true;
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
        throw new ConflictError("You already belong to this organization", { cause: error });
      }
      throw error;
    }
  }

  async listPending(
    organizationId: string,
    page: { skip: number; take: number },
  ): Promise<Page<InvitationSummary>> {
    const where = { organizationId, status: "PENDING" } as const;
    const [items, total] = await Promise.all([
      this.db.invitation.findMany({
        where,
        select: invitationSummarySelect,
        orderBy: { createdAt: "desc" },
        ...page,
      }),
      this.db.invitation.count({ where }),
    ]);
    return { items, total };
  }

  countActiveOwners(organizationId: string): Promise<number> {
    return this.db.membership.count({ where: { organizationId, role: "OWNER", status: "ACTIVE" } });
  }

  async listMembers(
    organizationId: string,
    page: { skip: number; take: number },
  ): Promise<Page<MemberSummary>> {
    const where = { organizationId };
    const [memberships, total] = await Promise.all([
      this.db.membership.findMany({
        where,
        select: {
          role: true,
          status: true,
          user: { select: { id: true, name: true, email: true } },
        },
        orderBy: [{ createdAt: "asc" }, { id: "asc" }],
        ...page,
      }),
      this.db.membership.count({ where }),
    ]);
    return {
      items: memberships.map(({ role, status, user }) => ({
        userId: user.id,
        name: user.name,
        email: user.email,
        role,
        status,
      })),
      total,
    };
  }
}
