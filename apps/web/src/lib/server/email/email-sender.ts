import "server-only";

import type { WebServerEnv } from "@adnova/config";
import type { Logger } from "@adnova/logger";
import type { EmailSender } from "@adnova/shared";

import { createDevOutboxEmailSender } from "./dev-outbox-email-sender";
import { createDisabledEmailSender } from "./disabled-email-sender";
import { createResendEmailSender } from "./resend-email-sender";

type EmailEnv = Pick<
  WebServerEnv,
  "EMAIL_PROVIDER" | "EMAIL_FROM" | "RESEND_API_KEY" | "DEV_OUTBOX_DIR"
>;

/**
 * Selects the email adapter from validated configuration. Called only by the composition root
 * (`lib/server/services.ts`). The env schema already guarantees that `resend` has a key and a
 * sender and that `dev-outbox` never runs in production; the checks here keep the types honest.
 */
export function createEmailSender(env: EmailEnv, logger: Logger): EmailSender {
  switch (env.EMAIL_PROVIDER) {
    case "disabled":
      return createDisabledEmailSender();
    case "dev-outbox":
      return createDevOutboxEmailSender({ directory: env.DEV_OUTBOX_DIR, logger });
    case "resend": {
      if (env.RESEND_API_KEY === undefined || env.EMAIL_FROM === undefined) {
        throw new Error("Resend email requires RESEND_API_KEY and EMAIL_FROM");
      }
      return createResendEmailSender({ apiKey: env.RESEND_API_KEY, from: env.EMAIL_FROM, logger });
    }
  }
}
