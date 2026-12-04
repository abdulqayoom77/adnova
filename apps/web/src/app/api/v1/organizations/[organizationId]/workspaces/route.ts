import { created, ok } from "@/lib/api/response";
import { apiRoute } from "@/lib/api/route";
import { parseJsonBody } from "@/lib/api/validation";
import { getWorkspaceService } from "@/lib/server/services";
import { requireActor } from "@/modules/auth";
import { createWorkspaceInputSchema } from "@/modules/workspaces";

type Context = RouteContext<"/api/v1/organizations/[organizationId]/workspaces">;

/**
 * GET /api/v1/organizations/:organizationId/workspaces
 *
 * The organization id comes from the URL and is untrusted: the workspace service
 * verifies the caller's membership before reading anything.
 */
export const GET = apiRoute<Context>(async ({ context }) => {
  const actor = await requireActor();
  const { organizationId } = await context.params;
  return ok(await getWorkspaceService().listWorkspaces(actor, organizationId));
});

/** POST /api/v1/organizations/:organizationId/workspaces */
export const POST = apiRoute<Context>(async ({ request, context }) => {
  const actor = await requireActor();
  const { organizationId } = await context.params;
  const input = await parseJsonBody(request, createWorkspaceInputSchema);
  return created(await getWorkspaceService().createWorkspace(actor, organizationId, input));
});
