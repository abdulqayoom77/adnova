/**
 * Public interface of the organizations module.
 * Other modules and the presentation layer import from here only.
 */
export type { OrganizationAccess, OrganizationSummary } from "./domain/organization";
export {
  createOrganizationService,
  type OrganizationService,
  type OrganizationServiceDeps,
} from "./application/organization-service";
export type { OrganizationRepository } from "./application/ports";
export { createOrganizationInputSchema, type CreateOrganizationInput } from "./application/schemas";
export { PrismaOrganizationRepository } from "./infrastructure/prisma-organization-repository";
