import { checkReadiness } from "@/lib/server/health";

export const dynamic = "force-dynamic";

/**
 * Readiness: can this instance serve traffic? Returns 200 when every required
 * dependency is reachable, 503 otherwise. The body never contains error details.
 */
export async function GET(): Promise<Response> {
  const { healthy, checks } = await checkReadiness();
  return Response.json(
    { status: healthy ? "ok" : "degraded", service: "web", checks },
    { status: healthy ? 200 : 503, headers: { "Cache-Control": "no-store" } },
  );
}
