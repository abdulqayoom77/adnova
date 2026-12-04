export interface DependencyHealth {
  readonly status: "up" | "down";
  readonly latencyMs: number;
}

/** Minimal surface needed for a health probe — keeps this testable without a database. */
export interface RawQueryable {
  $queryRaw<T = unknown>(query: TemplateStringsArray, ...values: unknown[]): PromiseLike<T>;
}

/**
 * Runs `SELECT 1` with a timeout. Never throws and never returns driver error
 * details, so the result is safe to expose on a public health endpoint.
 */
export async function checkDatabaseHealth(
  client: RawQueryable,
  timeoutMs = 2_000,
): Promise<DependencyHealth> {
  const started = performance.now();
  let timer: ReturnType<typeof setTimeout> | undefined;

  try {
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(() => {
        reject(new Error("database health check timed out"));
      }, timeoutMs);
    });
    await Promise.race([client.$queryRaw`SELECT 1`, timeout]);
    return { status: "up", latencyMs: Math.round(performance.now() - started) };
  } catch {
    return { status: "down", latencyMs: Math.round(performance.now() - started) };
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}
