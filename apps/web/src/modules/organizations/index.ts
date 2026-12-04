/**
 * Public interface of the organizations module.
 * Other modules and the presentation layer import from here only.
 */
export type { InvitableRole, InvitationAcceptor, InvitationSummary } from "./domain/invitation";
export { ASSIGNABLE_ROLES, type AssignableRole } from "./domain/member-management";
export type { MemberSummary, OrganizationAccess, OrganizationSummary } from "./domain/organization";
export {
  createInvitationService,
  type AcceptedInvitation,
  type InvitationService,
  type InvitationServiceDeps,
  type IssuedInvitation,
  type MemberView,
  type PendingInvitationView,
  type TeamView,
} from "./application/invitation-service";
export {
  createMemberService,
  type ChangedMemberRole,
  type MemberService,
  type MemberServiceDeps,
  type RemovedMember,
} from "./application/member-service";
export {
  createOrganizationService,
  type OrganizationService,
  type OrganizationServiceDeps,
} from "./application/organization-service";
export type {
  InvitationRepository,
  LockedMemberships,
  MemberRepository,
  OrganizationRepository,
} from "./application/ports";
export {
  acceptInvitationInputSchema,
  changeMemberRoleInputSchema,
  createInvitationInputSchema,
  createOrganizationInputSchema,
  type AcceptInvitationInput,
  type ChangeMemberRoleInput,
  type CreateInvitationInput,
  type CreateOrganizationInput,
} from "./application/schemas";
export { PrismaInvitationRepository } from "./infrastructure/prisma-invitation-repository";
export { PrismaMemberRepository } from "./infrastructure/prisma-member-repository";
export { PrismaOrganizationRepository } from "./infrastructure/prisma-organization-repository";
