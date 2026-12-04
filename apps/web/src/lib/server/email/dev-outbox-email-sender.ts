import "server-only";

import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

import type { Logger } from "@adnova/logger";
import type { EmailSender } from "@adnova/shared";

export interface DevOutboxEmailSenderOptions {
  /** Folder for rendered emails; relative paths resolve against the process working directory. */
  readonly directory: string;
  readonly logger: Logger;
  /** Injected for deterministic file names in tests. */
  readonly now?: () => Date;
  readonly randomId?: () => string;
}

/**
 * Local development only (env validation refuses it in production). Writes each message to
 * `<directory>/<timestamp>-<tag>-<id>.json` and `.html`, so invitation and other emails can be
 * opened without a provider. The folder is git-ignored. Contents are never logged.
 */
export function createDevOutboxEmailSender(options: DevOutboxEmailSenderOptions): EmailSender {
  const now = options.now ?? (() => new Date());
  const randomId = options.randomId ?? (() => crypto.randomUUID().slice(0, 8));
  const directory = path.resolve(options.directory);
  const logger = options.logger.child({ emailProvider: "dev-outbox" });

  return {
    async send(message) {
      const createdAt = now();
      const tag = message.tag.replace(/[^a-z0-9-]/gi, "-");
      const stem = `${createdAt.toISOString().replace(/[:.]/g, "-")}-${tag}-${randomId()}`;
      try {
        await mkdir(directory, { recursive: true });
        await writeFile(
          path.join(directory, `${stem}.json`),
          `${JSON.stringify({ ...message, createdAt: createdAt.toISOString() }, null, 2)}\n`,
          "utf8",
        );
        await writeFile(path.join(directory, `${stem}.html`), message.html, "utf8");
      } catch (error) {
        const reason = error instanceof Error ? error.name : "unknown";
        logger.warn({ tag: message.tag, reason }, "dev outbox write failed");
        return "failed";
      }
      logger.info({ tag: message.tag, file: `${stem}.json` }, "email written to dev outbox");
      return "sent";
    },
  };
}
