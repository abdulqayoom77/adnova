import { noContent, ok } from "@/lib/api/response";
import { apiRoute } from "@/lib/api/route";
import { parseJsonBody } from "@/lib/api/validation";
import { recordAuditEvent } from "@/lib/server/audit";
import { getMemberService } from "@/lib/server/services";
import { requireActor } from "@/modules/auth";
import { changeMemberRoleInputSchema } from "@/modules/organizations";

type Context = RouteContext<"/api/v1/organizations/[organizationId]/members/[userId]">;

/**
 * PATCH /api/v1/organizations/:organizationId/members/:userId  { role }
 *
 * Changes a member's role. Requires `members.manage_roles`; the service enforces rank rules (403)
 * and self-change and last-owner rules (409). OWNER cannot be assigned.
 */
export const PATCH = apiRoute<Context>(async ({ request, context, logger }) => {
  const actor = await requireActor();
  // Untrusted: the service rejects malformed or foreign ids as NOT_FOUND.
  const { organizationId, userId } = await context.params;
  const input = await parseJsonBody(request, changeMemberRoleInputSchema);
  const changed = await getMemberService().changeMemberRole(actor, organizationId, userId, input);

  if (changed.previousRole !== changed.member.role) {
    recordAuditEvent(logger, {
      action: "member.role_changed",
      actorId: actor.userId,
      organizationId,
      entityType: "membership",
      entityId: changed.member.userId,
      metadata: { from: changed.previousRole, to: changed.member.role },
    });
  }
  return ok(changed.member);
});

/**
 * DELETE /api/v1/organizations/:organizationId/members/:userId
 *
 * Removes a member; their access ends with their next request. Requires `members.remove`. To
 * remove yourself, use the leave endpoint.
 */
export const DELETE = apiRoute<Context>(async ({ context, logger }) => {
  const actor = await requireActor();
  const { organizationId, userId } = await context.params;
  const removed = await getMemberService().removeMember(actor, organizationId, userId);

  recordAuditEvent(logger, {
    action: "member.removed",
    actorId: actor.userId,
    organizationId,
    entityType: "membership",
    entityId: removed.userId,
    metadata: { role: removed.role },
  });
  return noContent();
});
