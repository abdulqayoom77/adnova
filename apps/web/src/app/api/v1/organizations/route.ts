import { created, ok } from "@/lib/api/response";
import { apiRoute } from "@/lib/api/route";
import { parseJsonBody } from "@/lib/api/validation";
import { recordAuditEvent } from "@/lib/server/audit";
import { getOrganizationService } from "@/lib/server/services";
import { requireActor } from "@/modules/auth";
import { createOrganizationInputSchema } from "@/modules/organizations";

/** GET /api/v1/organizations — organizations the current user belongs to. */
export const GET = apiRoute(async () => {
  const actor = await requireActor();
  const organizations = await getOrganizationService().listMyOrganizations(actor);
  return ok(organizations);
});

/** POST /api/v1/organizations — create an organization owned by the current user. */
export const POST = apiRoute(async ({ request, logger }) => {
  const actor = await requireActor();
  const input = await parseJsonBody(request, createOrganizationInputSchema);
  const organization = await getOrganizationService().createOrganization(actor, input);

  recordAuditEvent(logger, {
    action: "organization.created",
    actorId: actor.userId,
    organizationId: organization.id,
    entityType: "organization",
    entityId: organization.id,
  });
  return created(organization);
});
