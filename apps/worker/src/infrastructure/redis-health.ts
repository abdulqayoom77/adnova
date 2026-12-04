import type { Redis } from "ioredis";

import type { DependencyHealth } from "@adnova/database";

/** PING with a timeout. Never throws; never exposes error details. */
export async function checkRedisHealth(redis: Redis, timeoutMs = 2_000): Promise<DependencyHealth> {
  const started = performance.now();
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(() => {
        reject(new Error("redis health check timed out"));
      }, timeoutMs);
    });
    // ioredis rejects on any non-PONG/error reply, so resolving means Redis answered.
    await Promise.race([redis.ping(), timeout]);
    return { status: "up", latencyMs: Math.round(performance.now() - started) };
  } catch {
    return { status: "down", latencyMs: Math.round(performance.now() - started) };
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}
