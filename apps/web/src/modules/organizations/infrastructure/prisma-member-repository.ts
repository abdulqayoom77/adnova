import "server-only";

import type { Prisma, PrismaClient } from "@adnova/database";
import type { OrganizationRole } from "@adnova/permissions";
import { NotFoundError } from "@adnova/shared";

import type { LockedMemberships, MemberRepository } from "../application/ports";
import type { MemberSummary } from "../domain/organization";

const memberSelect = {
  role: true,
  status: true,
  user: { select: { id: true, name: true, email: true } },
} satisfies Prisma.MembershipSelect;

type MemberRow = Prisma.MembershipGetPayload<{ select: typeof memberSelect }>;

function toMember({ role, status, user }: MemberRow): MemberSummary {
  return { userId: user.id, name: user.name, email: user.email, role, status };
}

/** Membership reads and writes scoped to one organization, inside the locking transaction. */
class TransactionMemberships implements LockedMemberships {
  constructor(
    private readonly tx: Prisma.TransactionClient,
    private readonly organizationId: string,
  ) {}

  async findMember(userId: string): Promise<MemberSummary | null> {
    const row = await this.tx.membership.findFirst({
      where: { organizationId: this.organizationId, userId },
      select: memberSelect,
    });
    return row === null ? null : toMember(row);
  }

  countActiveOwners(): Promise<number> {
    return this.tx.membership.count({
      where: { organizationId: this.organizationId, role: "OWNER", status: "ACTIVE" },
    });
  }

  async updateRole(userId: string, role: OrganizationRole): Promise<MemberSummary> {
    const { count } = await this.tx.membership.updateMany({
      where: { organizationId: this.organizationId, userId },
      data: { role },
    });
    const member = count === 0 ? null : await this.findMember(userId);
    if (member === null) throw new NotFoundError("Member not found");
    return member;
  }

  async remove(userId: string): Promise<void> {
    const { count } = await this.tx.membership.deleteMany({
      where: { organizationId: this.organizationId, userId },
    });
    if (count === 0) throw new NotFoundError("Member not found");
  }
}

export class PrismaMemberRepository implements MemberRepository {
  constructor(private readonly db: PrismaClient) {}

  withLockedMemberships<T>(
    organizationId: string,
    work: (memberships: LockedMemberships) => Promise<T>,
  ): Promise<T> {
    return this.db.$transaction(async (tx) => {
      // Row lock on the organization: membership changes in one organization wait for each
      // other, and each then reads the memberships the previous one committed (READ COMMITTED
      // takes a fresh snapshot per statement). Without it, two owners demoting each other at
      // the same time could both see two owners and leave none. Parameterized tagged template.
      const locked = await tx.$queryRaw<{ id: string }[]>`
        SELECT id FROM organizations WHERE id = ${organizationId}::uuid FOR UPDATE`;
      if (locked.length === 0) throw new NotFoundError("Organization not found");
      return work(new TransactionMemberships(tx, organizationId));
    });
  }
}
