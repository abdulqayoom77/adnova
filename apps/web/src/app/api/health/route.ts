import { checkDatabaseHealth, type DependencyHealth } from "@adnova/database";

import { getDb } from "@/lib/server/db";
import { getLogger } from "@/lib/server/logger";

export const dynamic = "force-dynamic";

/**
 * Readiness: can this instance serve traffic? Returns 200 when every required
 * dependency is reachable, 503 otherwise. The body never contains error details.
 */
export async function GET(): Promise<Response> {
  let database: DependencyHealth;
  try {
    database = await checkDatabaseHealth(getDb());
  } catch (error) {
    // Typically invalid/missing configuration; details go to logs only.
    getLogger().error({ err: error }, "readiness check could not run");
    database = { status: "down", latencyMs: 0 };
  }

  const healthy = database.status === "up";
  return Response.json(
    { status: healthy ? "ok" : "degraded", service: "web", checks: { database } },
    { status: healthy ? 200 : 503, headers: { "Cache-Control": "no-store" } },
  );
}
