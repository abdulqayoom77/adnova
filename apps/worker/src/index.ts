import { EnvValidationError, loadWorkerEnv } from "@adnova/config";
import { checkDatabaseHealth, createPrismaClient } from "@adnova/database";
import { createLogger } from "@adnova/logger";
import { createRedisConnection } from "@adnova/queue";

import { createHealthServer } from "./infrastructure/health-server";
import { checkRedisHealth } from "./infrastructure/redis-health";
import { startQueues } from "./queues";

const SHUTDOWN_TIMEOUT_MS = 25_000;

async function main(): Promise<void> {
  const env = loadWorkerEnv(process.env);
  const logger = createLogger({
    service: "worker",
    level: env.LOG_LEVEL,
    environment: env.NODE_ENV,
  });

  const db = createPrismaClient({ connectionString: env.DATABASE_URL });
  const redis = createRedisConnection(env.REDIS_URL, { role: "worker" });
  redis.on("error", (error) => {
    logger.warn({ err: error }, "redis connection error");
  });

  const health = createHealthServer({
    database: () => checkDatabaseHealth(db),
    redis: () => checkRedisHealth(redis),
  });
  health.listen(env.WORKER_HEALTH_PORT, () => {
    logger.info({ port: env.WORKER_HEALTH_PORT }, "health server listening");
  });

  const { workers, queues } = await startQueues(env, redis, { db, logger });
  logger.info(
    { queues: workers.map((worker) => worker.name), concurrency: env.WORKER_CONCURRENCY },
    "worker started",
  );

  let shuttingDown = false;
  const shutdown = async (signal: string) => {
    if (shuttingDown) return;
    shuttingDown = true;
    logger.info({ signal }, "shutting down: finishing active jobs");

    const forceExit = setTimeout(() => {
      logger.error("shutdown timed out; exiting");
      process.exit(1);
    }, SHUTDOWN_TIMEOUT_MS);
    forceExit.unref();

    try {
      await Promise.all(workers.map((worker) => worker.close()));
      await Promise.all(queues.map((queue) => queue.close()));
      await new Promise<void>((resolve) =>
        health.close(() => {
          resolve();
        }),
      );
      await redis.quit();
      await db.$disconnect();
      logger.info("shutdown complete");
    } catch (error) {
      logger.error({ err: error }, "error during shutdown");
      process.exitCode = 1;
    }
  };

  process.once("SIGTERM", () => void shutdown("SIGTERM"));
  process.once("SIGINT", () => void shutdown("SIGINT"));
}

main().catch((error: unknown) => {
  if (error instanceof EnvValidationError) {
    // Readable configuration errors (variable names only, never values).
    console.error(error.message);
  } else {
    console.error("Worker failed to start:", error);
  }
  process.exit(1);
});
