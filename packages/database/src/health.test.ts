import { describe, expect, it } from "vitest";

import { checkDatabaseHealth, type RawQueryable } from "./health";

function fakeClient(behaviour: () => Promise<unknown>): RawQueryable {
  return {
    $queryRaw: <T>() => behaviour() as Promise<T>,
  };
}

describe("checkDatabaseHealth", () => {
  it("reports up when the probe succeeds", async () => {
    const result = await checkDatabaseHealth(
      fakeClient(() => Promise.resolve([{ "?column?": 1 }])),
    );
    expect(result.status).toBe("up");
  });

  it("reports down without leaking driver errors", async () => {
    const result = await checkDatabaseHealth(
      fakeClient(() => Promise.reject(new Error("password authentication failed for user x"))),
    );
    expect(result).toEqual({ status: "down", latencyMs: expect.any(Number) as number });
  });

  it("reports down when the probe exceeds the timeout", async () => {
    const result = await checkDatabaseHealth(
      fakeClient(() => new Promise(() => undefined)),
      10,
    );
    expect(result.status).toBe("down");
  });
});
