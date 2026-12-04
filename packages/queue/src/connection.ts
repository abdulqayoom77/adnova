import { Queue, type JobsOptions } from "bullmq";
import { Redis } from "ioredis";

import {
  jobContracts,
  parseJobPayload,
  type JobInput,
  type JobName,
  type QueueName,
} from "./contracts";

export interface RedisConnectionOptions {
  /** BullMQ workers need `null` (blocking commands); producers should fail fast. */
  readonly role: "worker" | "producer";
}

export function createRedisConnection(url: string, options: RedisConnectionOptions): Redis {
  return new Redis(url, {
    maxRetriesPerRequest: options.role === "worker" ? null : 3,
    enableReadyCheck: true,
    lazyConnect: false,
  });
}

/** Sensible defaults: bounded retries with exponential backoff, bounded history in Redis. */
export const DEFAULT_JOB_OPTIONS: JobsOptions = {
  attempts: 5,
  backoff: { type: "exponential", delay: 5_000 },
  removeOnComplete: { age: 24 * 3600, count: 1_000 },
  removeOnFail: { age: 7 * 24 * 3600 },
};

export function createQueue(name: QueueName, connection: Redis): Queue {
  return new Queue(name, { connection, defaultJobOptions: DEFAULT_JOB_OPTIONS });
}

/** Validates the payload against its contract before it ever reaches Redis. */
export async function enqueueJob<TName extends JobName>(
  queues: Readonly<Record<QueueName, Queue>>,
  name: TName,
  payload: JobInput<TName>,
  options: JobsOptions = {},
): Promise<string | undefined> {
  const data = parseJobPayload(name, payload);
  const job = await queues[jobContracts[name].queue].add(name, data, options);
  return job.id;
}
