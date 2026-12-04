/**
 * Public interface of the organizations module.
 * Other modules and the presentation layer import from here only.
 */
export type { InvitableRole, InvitationAcceptor, InvitationSummary } from "./domain/invitation";
export type { MemberSummary, OrganizationAccess, OrganizationSummary } from "./domain/organization";
export {
  createInvitationService,
  type AcceptedInvitation,
  type InvitationService,
  type InvitationServiceDeps,
  type IssuedInvitation,
  type PendingInvitationView,
  type TeamView,
} from "./application/invitation-service";
export {
  createOrganizationService,
  type OrganizationService,
  type OrganizationServiceDeps,
} from "./application/organization-service";
export type { InvitationRepository, OrganizationRepository } from "./application/ports";
export {
  acceptInvitationInputSchema,
  createInvitationInputSchema,
  createOrganizationInputSchema,
  type AcceptInvitationInput,
  type CreateInvitationInput,
  type CreateOrganizationInput,
} from "./application/schemas";
export { PrismaInvitationRepository } from "./infrastructure/prisma-invitation-repository";
export { PrismaOrganizationRepository } from "./infrastructure/prisma-organization-repository";
