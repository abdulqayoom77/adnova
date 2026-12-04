import { PrismaPg } from "@prisma/adapter-pg";

import { PrismaClient } from "./generated/prisma/client";

export interface CreatePrismaClientOptions {
  readonly connectionString: string;
  /** Log Prisma warnings/errors to stderr. Query logging is never enabled by default. */
  readonly logErrors?: boolean;
}

export function createPrismaClient(options: CreatePrismaClientOptions): PrismaClient {
  const adapter = new PrismaPg({ connectionString: options.connectionString });
  return new PrismaClient({
    adapter,
    log: options.logErrors === false ? [] : ["warn", "error"],
  });
}

/*
 * In development, Next.js hot reloading re-evaluates modules on every change.
 * Without caching on `globalThis`, each reload would open a new connection pool
 * and quickly exhaust PostgreSQL connections.
 */
const globalForPrisma = globalThis as typeof globalThis & {
  __adnovaPrisma?: { connectionString: string; client: PrismaClient };
};

export function getPrismaClient(connectionString: string): PrismaClient {
  const cached = globalForPrisma.__adnovaPrisma;
  if (cached?.connectionString === connectionString) return cached.client;

  const client = createPrismaClient({ connectionString });
  globalForPrisma.__adnovaPrisma = { connectionString, client };
  return client;
}
