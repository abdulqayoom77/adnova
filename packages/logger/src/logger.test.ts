import { Writable } from "node:stream";

import { describe, expect, it } from "vitest";

import { createLogger } from "./index";

function captureLogger() {
  const lines: Record<string, unknown>[] = [];
  const destination = new Writable({
    write(chunk: Buffer, _encoding, callback) {
      lines.push(JSON.parse(chunk.toString()) as Record<string, unknown>);
      callback();
    },
  });
  const logger = createLogger({ service: "test", level: "debug", destination });
  return { logger, lines };
}

describe("createLogger", () => {
  it("emits structured JSON with service metadata and string levels", () => {
    const { logger, lines } = captureLogger();
    logger.info({ requestId: "req-1" }, "hello");

    expect(lines[0]).toMatchObject({
      level: "info",
      service: "test",
      requestId: "req-1",
      msg: "hello",
    });
  });

  it("redacts secrets at the top level and one level deep", () => {
    const { logger, lines } = captureLogger();
    logger.info(
      {
        password: "hunter2",
        user: { email: "a@example.com", token: "abc" },
        headers: { authorization: "Bearer xyz", cookie: "session=1" },
      },
      "sensitive",
    );

    const line = JSON.stringify(lines[0]);
    expect(line).not.toContain("hunter2");
    expect(line).not.toContain("abc");
    expect(line).not.toContain("Bearer xyz");
    expect(line).not.toContain("session=1");
    expect(line).toContain("[REDACTED]");
    expect(line).toContain("a@example.com");
  });
});
