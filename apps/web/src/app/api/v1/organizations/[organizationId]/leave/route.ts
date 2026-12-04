import { noContent } from "@/lib/api/response";
import { apiRoute } from "@/lib/api/route";
import { recordAuditEvent } from "@/lib/server/audit";
import { getMemberService } from "@/lib/server/services";
import { requireActor } from "@/modules/auth";

type Context = RouteContext<"/api/v1/organizations/[organizationId]/leave">;

/**
 * POST /api/v1/organizations/:organizationId/leave
 *
 * The signed-in member leaves the organization. Any member may, except the last owner (409).
 */
export const POST = apiRoute<Context>(async ({ context, logger }) => {
  const actor = await requireActor();
  // Untrusted: requireAccess (inside the service) rejects malformed or foreign ids as NOT_FOUND.
  const { organizationId } = await context.params;
  const left = await getMemberService().leaveOrganization(actor, organizationId);

  recordAuditEvent(logger, {
    action: "member.left",
    actorId: actor.userId,
    organizationId,
    entityType: "membership",
    entityId: left.userId,
    metadata: { role: left.role },
  });
  return noContent();
});
