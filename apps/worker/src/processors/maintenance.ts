import { UnrecoverableError, type Job } from "bullmq";

import type { PrismaClient } from "@adnova/database";
import type { Logger } from "@adnova/logger";
import {
  parseJobPayload,
  QUEUES,
  type JobName,
  type JobPayload,
  type jobContracts,
} from "@adnova/queue";

import { purgeExpiredSessions } from "../jobs/purge-expired-sessions";

export interface ProcessorDeps {
  readonly db: PrismaClient;
  readonly logger: Logger;
}

/** Job names whose contract assigns them to the maintenance queue. */
type MaintenanceJobName = {
  [K in JobName]: (typeof jobContracts)[K]["queue"] extends typeof QUEUES.maintenance ? K : never;
}[JobName];

type MaintenanceHandlers = {
  [K in MaintenanceJobName]: (payload: JobPayload<K>, logger: Logger) => Promise<unknown>;
};

/**
 * Routes jobs on the maintenance queue to their handlers.
 * The handler map is exhaustive at compile time: adding a maintenance job contract
 * without a handler is a type error. Unknown jobs and invalid payloads fail
 * permanently (no retries), because retrying cannot fix them.
 */
export function createMaintenanceProcessor(deps: ProcessorDeps) {
  const handlers: MaintenanceHandlers = {
    "auth.purge-expired-sessions": async (payload, logger) => {
      const result = await purgeExpiredSessions(deps.db, payload);
      logger.info(result, "purged expired auth records");
      return result;
    },
  };

  const isMaintenanceJob = (name: string): name is MaintenanceJobName =>
    Object.hasOwn(handlers, name);

  // Generic over K so TypeScript correlates each job name with its payload and handler.
  function run<K extends MaintenanceJobName>(
    name: K,
    data: unknown,
    logger: Logger,
  ): ReturnType<MaintenanceHandlers[K]> {
    let payload: JobPayload<K>;
    try {
      payload = parseJobPayload(name, data);
    } catch (error) {
      throw new UnrecoverableError(`Invalid payload for "${name}": ${String(error)}`);
    }
    return handlers[name](payload, logger) as ReturnType<MaintenanceHandlers[K]>;
  }

  return async (job: Job): Promise<unknown> => {
    if (!isMaintenanceJob(job.name)) {
      throw new UnrecoverableError(`Unknown job "${job.name}" on the maintenance queue`);
    }
    const logger = deps.logger.child({
      queue: QUEUES.maintenance,
      jobId: job.id,
      jobName: job.name,
    });
    return run(job.name, job.data, logger);
  };
}
