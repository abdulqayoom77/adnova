import { Worker, type Queue } from "bullmq";
import type { Redis } from "ioredis";

import type { WorkerEnv } from "@adnova/config";
import { QUEUES, createQueue } from "@adnova/queue";

import { createMaintenanceProcessor, type ProcessorDeps } from "../processors/maintenance";

export interface StartedQueues {
  readonly workers: readonly Worker[];
  readonly queues: readonly Queue[];
}

/**
 * Registers every queue consumer and recurring schedule.
 * Adding a queue: define its contract in @adnova/queue, write a processor, register it here.
 */
export async function startQueues(
  env: WorkerEnv,
  connection: Redis,
  deps: ProcessorDeps,
): Promise<StartedQueues> {
  const maintenanceQueue = createQueue(QUEUES.maintenance, connection);

  // Idempotent: re-running on every boot updates the schedule instead of duplicating it.
  await maintenanceQueue.upsertJobScheduler(
    "auth.purge-expired-sessions:hourly",
    { pattern: "0 * * * *" },
    { name: "auth.purge-expired-sessions", data: { graceHours: 24 } },
  );

  const maintenanceWorker = new Worker(QUEUES.maintenance, createMaintenanceProcessor(deps), {
    connection,
    concurrency: env.WORKER_CONCURRENCY,
  });

  for (const worker of [maintenanceWorker]) {
    worker.on("failed", (job, error) => {
      deps.logger.error(
        {
          err: error,
          queue: worker.name,
          jobId: job?.id,
          jobName: job?.name,
          attempts: job?.attemptsMade,
        },
        "job failed",
      );
    });
    worker.on("error", (error) => {
      deps.logger.error({ err: error, queue: worker.name }, "worker error");
    });
  }

  return { workers: [maintenanceWorker], queues: [maintenanceQueue] };
}
