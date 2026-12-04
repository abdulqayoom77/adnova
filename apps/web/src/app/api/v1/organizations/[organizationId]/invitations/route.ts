import { created } from "@/lib/api/response";
import { apiRoute } from "@/lib/api/route";
import { parseJsonBody } from "@/lib/api/validation";
import { recordAuditEvent } from "@/lib/server/audit";
import { enforceRateLimit } from "@/lib/server/rate-limit";
import { getInvitationIssueRateLimiter, getInvitationService } from "@/lib/server/services";
import { requireActor } from "@/modules/auth";
import { createInvitationInputSchema } from "@/modules/organizations";

type Context = RouteContext<"/api/v1/organizations/[organizationId]/invitations">;

/** The response carries the one-time invite link; nothing may cache it. */
const NO_STORE = { "cache-control": "no-store" } as const;

/**
 * POST /api/v1/organizations/:organizationId/invitations
 *
 * Creates an invitation and returns its link to the inviter, once. Only the token's hash is
 * stored; the link cannot be fetched again (re-issue instead). Requires `members.invite`.
 */
export const POST = apiRoute<Context>(async ({ request, context, logger }) => {
  const actor = await requireActor();
  await enforceRateLimit(getInvitationIssueRateLimiter(), `invitation-issue:${actor.userId}`);
  // Untrusted: requireAccess (inside the service) rejects malformed or foreign ids as NOT_FOUND.
  const { organizationId } = await context.params;
  const input = await parseJsonBody(request, createInvitationInputSchema);
  const issued = await getInvitationService().createInvitation(actor, organizationId, input);

  recordAuditEvent(logger, {
    action: "invitation.created",
    actorId: actor.userId,
    organizationId,
    entityType: "invitation",
    entityId: issued.invitation.id,
    metadata: { role: issued.invitation.role, emailDelivery: issued.emailDelivery },
  });
  return created(issued, { headers: NO_STORE });
});
