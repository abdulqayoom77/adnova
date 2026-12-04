import "server-only";

import { AppError, ErrorCode } from "@adnova/shared";

/**
 * Rate-limiting boundary.
 *
 * `RateLimiter` is the contract used by route handlers. The in-memory fixed-window
 * implementation is correct for a single process only; before running more than one
 * web instance, provide a Redis-backed implementation of the same interface.
 * Authentication endpoints are additionally rate limited by Better Auth itself.
 */

export interface RateLimitResult {
  readonly allowed: boolean;
  readonly remaining: number;
  readonly resetAt: number;
}

export interface RateLimiter {
  consume(key: string): Promise<RateLimitResult>;
}

export interface FixedWindowOptions {
  readonly limit: number;
  readonly windowMs: number;
  readonly now?: () => number;
  /** Upper bound on tracked keys, to keep memory bounded under key-spraying. */
  readonly maxKeys?: number;
}

export function createInMemoryRateLimiter(options: FixedWindowOptions): RateLimiter {
  const now = options.now ?? Date.now;
  const maxKeys = options.maxKeys ?? 10_000;
  const windows = new Map<string, { count: number; resetAt: number }>();

  return {
    consume(key) {
      const current = now();
      let window = windows.get(key);
      if (window === undefined || window.resetAt <= current) {
        if (windows.size >= maxKeys) {
          for (const [storedKey, stored] of windows) {
            if (stored.resetAt <= current) windows.delete(storedKey);
          }
          if (windows.size >= maxKeys) {
            const oldest = windows.keys().next();
            if (oldest.done !== true) windows.delete(oldest.value);
          }
        }
        window = { count: 0, resetAt: current + options.windowMs };
        windows.set(key, window);
      }
      window.count += 1;
      return Promise.resolve({
        allowed: window.count <= options.limit,
        remaining: Math.max(0, options.limit - window.count),
        resetAt: window.resetAt,
      });
    },
  };
}

/** Consumes one unit for `key` and throws `RATE_LIMITED` (429) when the limit is exceeded. */
export async function enforceRateLimit(limiter: RateLimiter, key: string): Promise<void> {
  const result = await limiter.consume(key);
  if (!result.allowed) {
    throw new AppError(ErrorCode.RATE_LIMITED, "Too many requests. Please try again later.");
  }
}
