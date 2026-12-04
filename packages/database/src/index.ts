import type { Prisma as PrismaNamespace } from "./generated/prisma/client";

export { createPrismaClient, getPrismaClient, type CreatePrismaClientOptions } from "./client";
export { checkDatabaseHealth, type DependencyHealth, type RawQueryable } from "./health";

export { Prisma, PrismaClient } from "./generated/prisma/client";
export type {
  Account,
  Invitation,
  Membership,
  Organization,
  Session,
  User,
  Verification,
  Workspace,
} from "./generated/prisma/client";
export {
  InvitationStatus,
  MembershipStatus,
  OrganizationRole,
  OrganizationStatus,
  WorkspaceStatus,
} from "./generated/prisma/enums";

/** Prisma interactive-transaction client, for repositories that accept either a client or a tx. */
export type TransactionClient = PrismaNamespace.TransactionClient;
