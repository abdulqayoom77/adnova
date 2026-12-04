import { ok } from "@/lib/api/response";
import { apiRoute } from "@/lib/api/route";
import { parseJsonBody } from "@/lib/api/validation";
import { recordAuditEvent } from "@/lib/server/audit";
import { enforceRateLimit } from "@/lib/server/rate-limit";
import { getInvitationAcceptRateLimiter, getInvitationService } from "@/lib/server/services";
import { requireUser } from "@/modules/auth";
import { acceptInvitationInputSchema } from "@/modules/organizations";

/**
 * POST /api/v1/invitations/accept  { token }
 *
 * The token (from the link's fragment) is the capability: it is single use, expires, and is
 * bound to the invited email, which must match the signed-in user's email. The token travels
 * in the JSON body, never the URL, so it stays out of request logs.
 */
export const POST = apiRoute(async ({ request, logger }) => {
  const user = await requireUser();
  await enforceRateLimit(getInvitationAcceptRateLimiter(), `invitation-accept:${user.id}`);
  const input = await parseJsonBody(request, acceptInvitationInputSchema);
  const accepted = await getInvitationService().acceptInvitation(
    { userId: user.id, email: user.email, emailVerified: user.emailVerified },
    input,
  );

  recordAuditEvent(logger, {
    action: "invitation.accepted",
    actorId: user.id,
    organizationId: accepted.organizationId,
    entityType: "membership",
    entityId: user.id,
    metadata: { role: accepted.role },
  });
  return ok(accepted);
});
