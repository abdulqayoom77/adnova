import "server-only";

import type { Logger } from "@adnova/logger";

/**
 * Audit-event convention for security-sensitive actions (membership and role
 * changes, sharing, approvals, deletions, billing).
 *
 * Until the `audit_logs` table ships with the organizations settings work, events are
 * emitted as structured log lines tagged `audit: true` so they can be filtered and
 * retained. The function signature is the stable contract; only its storage will change.
 */
export interface AuditEvent {
  readonly action: string;
  readonly actorId: string | null;
  readonly organizationId: string;
  readonly entityType: string;
  readonly entityId: string;
  readonly metadata?: Readonly<Record<string, string | number | boolean | null>>;
}

export function recordAuditEvent(logger: Logger, event: AuditEvent): void {
  logger.info({ audit: true, ...event }, `audit: ${event.action}`);
}
