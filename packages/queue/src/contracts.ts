import { z } from "zod";

/**
 * Job contracts shared by producers (web) and consumers (worker).
 *
 * Every job has a queue, a name and a Zod-validated payload. Payloads are
 * validated when enqueued *and* when processed, because data in Redis can
 * outlive the code that wrote it.
 */

export const QUEUES = {
  maintenance: "maintenance",
} as const;

export type QueueName = (typeof QUEUES)[keyof typeof QUEUES];

export const jobContracts = {
  "auth.purge-expired-sessions": {
    queue: QUEUES.maintenance,
    payload: z.object({
      /** Keep expired rows this long before deleting them (useful for support/audit). */
      graceHours: z
        .number()
        .int()
        .min(0)
        .max(24 * 30)
        .default(24),
    }),
  },
} as const satisfies Record<string, { queue: QueueName; payload: z.ZodType }>;

export type JobName = keyof typeof jobContracts;
export type JobPayload<TName extends JobName> = z.output<(typeof jobContracts)[TName]["payload"]>;
export type JobInput<TName extends JobName> = z.input<(typeof jobContracts)[TName]["payload"]>;

export function isJobName(value: string): value is JobName {
  return Object.hasOwn(jobContracts, value);
}

export function parseJobPayload<TName extends JobName>(
  name: TName,
  payload: unknown,
): JobPayload<TName> {
  return jobContracts[name].payload.parse(payload) as JobPayload<TName>;
}
