/**
 * Outbound email port (ADR 0007).
 *
 * Application services depend on this interface only. The web composition root picks the
 * adapter (Resend, local dev outbox or disabled) from validated configuration.
 *
 * Messages may carry secrets (for example an invitation link), so adapters must never log
 * `subject`, `text`, `html` or the recipient address. They log the `tag` and the outcome only.
 */
export interface EmailMessage {
  readonly to: string;
  readonly subject: string;
  readonly text: string;
  readonly html: string;
  /** Short, non-sensitive label for logs, e.g. "organization-invitation". */
  readonly tag: string;
}

/**
 * - `sent`: the provider accepted the message (or the dev outbox stored it).
 * - `disabled`: email delivery is switched off; nothing was attempted.
 * - `failed`: delivery was attempted and failed; the adapter logged why (without content).
 */
export type EmailDeliveryStatus = "sent" | "disabled" | "failed";

export interface EmailSender {
  /** Never throws for delivery problems: they are reported as `failed`. */
  send(message: EmailMessage): Promise<EmailDeliveryStatus>;
}
