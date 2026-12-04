import { ok } from "@/lib/api/response";
import { apiRoute } from "@/lib/api/route";
import { recordAuditEvent } from "@/lib/server/audit";
import { enforceRateLimit } from "@/lib/server/rate-limit";
import { getInvitationIssueRateLimiter, getInvitationService } from "@/lib/server/services";
import { requireActor } from "@/modules/auth";

type Context =
  RouteContext<"/api/v1/organizations/[organizationId]/invitations/[invitationId]/reissue">;

/**
 * POST /api/v1/organizations/:organizationId/invitations/:invitationId/reissue
 *
 * Issues a new link for a pending invitation and resets its 7-day expiry. The previous link
 * stops working immediately. The new link is returned once. Requires `members.invite`.
 */
export const POST = apiRoute<Context>(async ({ context, logger }) => {
  const actor = await requireActor();
  await enforceRateLimit(getInvitationIssueRateLimiter(), `invitation-issue:${actor.userId}`);
  const { organizationId, invitationId } = await context.params;
  const issued = await getInvitationService().reissueInvitation(
    actor,
    organizationId,
    invitationId,
  );

  recordAuditEvent(logger, {
    action: "invitation.reissued",
    actorId: actor.userId,
    organizationId,
    entityType: "invitation",
    entityId: issued.invitation.id,
    metadata: { role: issued.invitation.role, emailDelivery: issued.emailDelivery },
  });
  return ok(issued, { headers: { "cache-control": "no-store" } });
});
