import type { JobPayload } from "@adnova/queue";

/** The minimal database surface this job needs — keeps it unit-testable without Prisma. */
export interface PurgeExpiredSessionsDb {
  session: { deleteMany(args: { where: { expiresAt: { lt: Date } } }): Promise<{ count: number }> };
  verification: {
    deleteMany(args: { where: { expiresAt: { lt: Date } } }): Promise<{ count: number }>;
  };
}

export interface PurgeExpiredSessionsResult {
  readonly sessionsDeleted: number;
  readonly verificationsDeleted: number;
  readonly cutoff: string;
}

/**
 * Deletes authentication sessions and verification tokens that expired more than
 * `graceHours` ago. Idempotent: running it twice deletes nothing the second time.
 */
export async function purgeExpiredSessions(
  db: PurgeExpiredSessionsDb,
  payload: JobPayload<"auth.purge-expired-sessions">,
  now: Date = new Date(),
): Promise<PurgeExpiredSessionsResult> {
  const cutoff = new Date(now.getTime() - payload.graceHours * 3_600_000);
  const where = { expiresAt: { lt: cutoff } };

  const sessions = await db.session.deleteMany({ where });
  const verifications = await db.verification.deleteMany({ where });

  return {
    sessionsDeleted: sessions.count,
    verificationsDeleted: verifications.count,
    cutoff: cutoff.toISOString(),
  };
}
