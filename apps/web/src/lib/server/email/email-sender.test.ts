import { mkdtemp, readFile, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

import { afterEach, describe, expect, it, vi } from "vitest";

import { createLogger, type Logger } from "@adnova/logger";
import type { EmailMessage } from "@adnova/shared";

import { createDevOutboxEmailSender } from "./dev-outbox-email-sender";
import { createDisabledEmailSender } from "./disabled-email-sender";
import { createEmailSender } from "./email-sender";
import { createResendEmailSender } from "./resend-email-sender";

const SECRET_LINK = "https://adnova.vercel.app/invite#token=raw-secret-token-value";

const message: EmailMessage = {
  to: "invitee@example.test",
  subject: "You're invited to Acme",
  text: `Join here: ${SECRET_LINK}`,
  html: `<a href="${SECRET_LINK}">Join</a>`,
  tag: "organization-invitation",
};

/** A real logger writing into memory, so tests can prove what never reaches the logs. */
function captureLogs(): { logger: Logger; output: () => string } {
  const lines: string[] = [];
  const logger = createLogger({
    service: "test",
    level: "trace",
    destination: { write: (line: string) => void lines.push(line) },
  });
  return { logger, output: () => lines.join("") };
}

function expectNoMessageContent(logs: string): void {
  expect(logs).not.toContain("raw-secret-token-value");
  expect(logs).not.toContain(message.to);
  expect(logs).not.toContain(message.subject);
}

describe("disabled email sender", () => {
  it("sends nothing and reports disabled", async () => {
    await expect(createDisabledEmailSender().send(message)).resolves.toBe("disabled");
  });
});

describe("Resend email sender", () => {
  it("posts the message to Resend with the API key and reports sent", async () => {
    const { logger, output } = captureLogs();
    const fetchMock = vi.fn<typeof fetch>(() =>
      Promise.resolve(Response.json({ id: "email_1" }, { status: 200 })),
    );
    const sender = createResendEmailSender({
      apiKey: "re_test_key",
      from: "ADNOVA <team@mail.example.com>",
      logger,
      fetch: fetchMock,
    });

    await expect(sender.send(message)).resolves.toBe("sent");

    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect(url).toBe("https://api.resend.com/emails");
    expect(new Headers(init?.headers).get("authorization")).toBe("Bearer re_test_key");
    expect(JSON.parse(typeof init?.body === "string" ? init.body : "")).toMatchObject({
      from: "ADNOVA <team@mail.example.com>",
      to: [message.to],
      subject: message.subject,
      text: message.text,
      html: message.html,
    });
    expectNoMessageContent(output());
    expect(output()).not.toContain("re_test_key");
  });

  it("reports failed on a provider error without logging the response or the message", async () => {
    const { logger, output } = captureLogs();
    const sender = createResendEmailSender({
      apiKey: "re_test_key",
      from: "team@mail.example.com",
      logger,
      fetch: () =>
        Promise.resolve(
          Response.json({ message: `domain not verified for ${message.to}` }, { status: 403 }),
        ),
    });

    await expect(sender.send(message)).resolves.toBe("failed");
    expect(output()).toContain('"status":403');
    expectNoMessageContent(output());
  });

  it("reports failed on a network error instead of throwing", async () => {
    const { logger, output } = captureLogs();
    const sender = createResendEmailSender({
      apiKey: "re_test_key",
      from: "team@mail.example.com",
      logger,
      fetch: () => Promise.reject(new TypeError(`fetch failed for ${SECRET_LINK}`)),
    });

    await expect(sender.send(message)).resolves.toBe("failed");
    expectNoMessageContent(output());
  });
});

describe("dev outbox email sender", () => {
  let directory: string | undefined;

  afterEach(async () => {
    if (directory !== undefined) await rm(directory, { recursive: true, force: true });
  });

  it("writes the rendered message to the outbox folder and logs only the file name", async () => {
    directory = await mkdtemp(path.join(tmpdir(), "adnova-outbox-"));
    const { logger, output } = captureLogs();
    const sender = createDevOutboxEmailSender({
      directory,
      logger,
      now: () => new Date("2026-12-04T10:00:00.000Z"),
      randomId: () => "abc123",
    });

    await expect(sender.send(message)).resolves.toBe("sent");

    const files = (await readdir(directory)).sort();
    const stem = "2026-12-04T10-00-00-000Z-organization-invitation-abc123";
    expect(files).toEqual([`${stem}.html`, `${stem}.json`]);
    const stored = JSON.parse(await readFile(path.join(directory, `${stem}.json`), "utf8")) as {
      to: string;
      text: string;
    };
    expect(stored.to).toBe(message.to);
    expect(stored.text).toContain(SECRET_LINK);
    expect(await readFile(path.join(directory, `${stem}.html`), "utf8")).toBe(message.html);
    expectNoMessageContent(output());
  });

  it("reports failed when the folder cannot be written", async () => {
    directory = await mkdtemp(path.join(tmpdir(), "adnova-outbox-"));
    const { logger } = captureLogs();
    // An existing file where the folder should be makes mkdir fail.
    await createDevOutboxEmailSender({ directory, logger, randomId: () => "x" }).send(message);
    const [existing] = await readdir(directory);
    if (existing === undefined) throw new Error("expected an outbox file");
    const sender = createDevOutboxEmailSender({
      directory: path.join(directory, existing, "nested"),
      logger,
    });
    await expect(sender.send(message)).resolves.toBe("failed");
  });
});

describe("createEmailSender", () => {
  const { logger } = captureLogs();
  const base = { DEV_OUTBOX_DIR: ".dev-outbox" } as const;

  it("selects the disabled adapter by default", async () => {
    const sender = createEmailSender({ ...base, EMAIL_PROVIDER: "disabled" }, logger);
    await expect(sender.send(message)).resolves.toBe("disabled");
  });

  it("refuses Resend without credentials", () => {
    expect(() => createEmailSender({ ...base, EMAIL_PROVIDER: "resend" }, logger)).toThrow(
      /RESEND_API_KEY/,
    );
  });
});
