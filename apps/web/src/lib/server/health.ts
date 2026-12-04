import "server-only";

import { checkDatabaseHealth, type DependencyHealth } from "@adnova/database";

import { getDb } from "./db";
import { getLogger } from "./logger";

export interface ReadinessReport {
  readonly healthy: boolean;
  readonly checks: { readonly database: DependencyHealth };
}

/**
 * Readiness of this web instance: is every required dependency reachable?
 * Never throws; failures are logged and reported as "down" without details.
 */
export async function checkReadiness(): Promise<ReadinessReport> {
  let database: DependencyHealth;
  try {
    database = await checkDatabaseHealth(getDb());
  } catch (error) {
    // Typically invalid/missing configuration; details go to logs only.
    getLogger().error({ err: error }, "readiness check could not run");
    database = { status: "down", latencyMs: 0 };
  }
  return { healthy: database.status === "up", checks: { database } };
}
