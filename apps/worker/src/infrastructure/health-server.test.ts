import type { AddressInfo } from "node:net";

import { afterEach, describe, expect, it } from "vitest";

import { createHealthServer, type HealthCheck } from "./health-server";

let close: (() => Promise<void>) | undefined;

afterEach(async () => {
  await close?.();
  close = undefined;
});

async function start(checks: Record<string, HealthCheck>): Promise<string> {
  const server = createHealthServer(checks);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  close = () =>
    new Promise((resolve) =>
      server.close(() => {
        resolve();
      }),
    );
  const { port } = server.address() as AddressInfo;
  return `http://127.0.0.1:${String(port)}`;
}

const up: HealthCheck = () => Promise.resolve({ status: "up", latencyMs: 1 });
const down: HealthCheck = () => Promise.resolve({ status: "down", latencyMs: 5 });

describe("createHealthServer", () => {
  it("reports liveness without checking dependencies", async () => {
    const base = await start({ redis: down });
    const response = await fetch(`${base}/health/live`);
    expect(response.status).toBe(200);
  });

  it("is ready only when every dependency is up", async () => {
    expect((await fetch(`${await start({ redis: up, database: up })}/health/ready`)).status).toBe(
      200,
    );
    await close?.();

    const response = await fetch(`${await start({ redis: up, database: down })}/health/ready`);
    expect(response.status).toBe(503);
    expect(await response.json()).toMatchObject({
      status: "degraded",
      checks: { database: { status: "down" } },
    });
  });

  it("rejects unknown paths and methods", async () => {
    const base = await start({});
    expect((await fetch(`${base}/nope`)).status).toBe(404);
    expect((await fetch(`${base}/health/live`, { method: "POST" })).status).toBe(405);
  });
});
