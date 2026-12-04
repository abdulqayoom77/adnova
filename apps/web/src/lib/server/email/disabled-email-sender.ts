import "server-only";

import type { EmailSender } from "@adnova/shared";

/**
 * Used while there is no verified sending domain (ADR 0007). Nothing is sent and nothing about the
 * message is logged; flows that need to reach someone (invitations) rely on copy-link delivery.
 */
export function createDisabledEmailSender(): EmailSender {
  return {
    send() {
      return Promise.resolve("disabled");
    },
  };
}
