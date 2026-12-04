import { describe, expect, it } from "vitest";

import { createInMemoryRateLimiter } from "./rate-limit";

describe("createInMemoryRateLimiter", () => {
  it("allows up to the limit within a window, then blocks", async () => {
    let time = 0;
    const limiter = createInMemoryRateLimiter({ limit: 2, windowMs: 1_000, now: () => time });

    expect((await limiter.consume("ip:1")).allowed).toBe(true);
    expect((await limiter.consume("ip:1")).allowed).toBe(true);
    const blocked = await limiter.consume("ip:1");
    expect(blocked).toMatchObject({ allowed: false, remaining: 0, resetAt: 1_000 });

    // Other keys are independent.
    expect((await limiter.consume("ip:2")).allowed).toBe(true);

    // A new window resets the count.
    time = 1_000;
    expect((await limiter.consume("ip:1")).allowed).toBe(true);
  });

  it("keeps the number of tracked keys bounded", async () => {
    const limiter = createInMemoryRateLimiter({ limit: 1, windowMs: 60_000, maxKeys: 2 });
    await limiter.consume("a");
    await limiter.consume("b");
    await limiter.consume("c");
    // "a" was evicted, so it starts a fresh window.
    expect((await limiter.consume("a")).allowed).toBe(true);
  });
});
