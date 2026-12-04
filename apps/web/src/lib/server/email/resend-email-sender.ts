import "server-only";

import type { Logger } from "@adnova/logger";
import type { EmailSender } from "@adnova/shared";

const RESEND_ENDPOINT = "https://api.resend.com/emails";
const REQUEST_TIMEOUT_MS = 10_000;

export interface ResendEmailSenderOptions {
  readonly apiKey: string;
  /** e.g. `ADNOVA <team@mail.example.com>`; the domain must be verified in Resend. */
  readonly from: string;
  readonly logger: Logger;
  /** Injected in tests. */
  readonly fetch?: typeof fetch;
}

/**
 * Sends through Resend's HTTP API with `fetch`, so no SDK dependency is needed.
 *
 * Never logs the recipient, subject, body or the provider's response body (which can echo
 * them). Failures are logged with the HTTP status and reported as `failed`: the caller decides
 * what that means (for invitations, the copy link still works).
 */
export function createResendEmailSender(options: ResendEmailSenderOptions): EmailSender {
  const doFetch = options.fetch ?? fetch;
  const logger = options.logger.child({ emailProvider: "resend" });

  return {
    async send(message) {
      let response: Response;
      try {
        response = await doFetch(RESEND_ENDPOINT, {
          method: "POST",
          headers: {
            authorization: `Bearer ${options.apiKey}`,
            "content-type": "application/json",
          },
          body: JSON.stringify({
            from: options.from,
            to: [message.to],
            subject: message.subject,
            text: message.text,
            html: message.html,
            tags: [{ name: "category", value: message.tag }],
          }),
          signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
        });
      } catch (error) {
        const reason = error instanceof Error ? error.name : "unknown";
        logger.warn({ tag: message.tag, reason }, "email delivery failed (network)");
        return "failed";
      }

      if (!response.ok) {
        logger.warn({ tag: message.tag, status: response.status }, "email delivery failed");
        return "failed";
      }
      logger.info({ tag: message.tag }, "email sent");
      return "sent";
    },
  };
}
