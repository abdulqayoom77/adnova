import { createServer, type Server } from "node:http";

import type { DependencyHealth } from "@adnova/database";

export type HealthCheck = () => Promise<DependencyHealth>;

/**
 * Tiny HTTP server for orchestrator probes:
 *   GET /health/live   → 200 while the process runs.
 *   GET /health/ready  → 200 if every dependency is up, else 503.
 * Bodies contain statuses and latencies only — never error details.
 */
export function createHealthServer(checks: Readonly<Record<string, HealthCheck>>): Server {
  return createServer((request, response) => {
    const send = (status: number, body: unknown) => {
      response.writeHead(status, {
        "content-type": "application/json",
        "cache-control": "no-store",
      });
      response.end(JSON.stringify(body));
    };

    if (request.method !== "GET") {
      send(405, { status: "method_not_allowed" });
      return;
    }

    if (request.url === "/health/live") {
      send(200, { status: "ok", service: "worker" });
      return;
    }

    if (request.url === "/health/ready" || request.url === "/health") {
      void Promise.all(
        Object.entries(checks).map(async ([name, check]) => [name, await check()] as const),
      ).then((results) => {
        const healthy = results.every(([, result]) => result.status === "up");
        send(healthy ? 200 : 503, {
          status: healthy ? "ok" : "degraded",
          service: "worker",
          checks: Object.fromEntries(results),
        });
      });
      return;
    }

    send(404, { status: "not_found" });
  });
}
