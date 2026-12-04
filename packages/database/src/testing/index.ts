import { loadTestEnv } from "@adnova/config";

import { createPrismaClient } from "../client";
import type { PrismaClient } from "../generated/prisma/client";

/**
 * Test-only helpers. Every helper resolves the database through TEST_DATABASE_URL,
 * which is validated to point at a database whose name contains "test".
 * They never fall back to DATABASE_URL.
 */

export function getTestDatabaseUrl(): string {
  return loadTestEnv(process.env).TEST_DATABASE_URL;
}

export function createTestPrismaClient(): PrismaClient {
  return createPrismaClient({ connectionString: getTestDatabaseUrl(), logErrors: false });
}

/** Removes all rows from every application table while keeping the migrated schema. */
export async function resetTestDatabase(client: PrismaClient): Promise<void> {
  const rows = await client.$queryRaw<{ tablename: string }[]>`
    SELECT tablename FROM pg_tables
    WHERE schemaname = current_schema() AND tablename <> '_prisma_migrations'
  `;
  if (rows.length === 0) return;
  const tables = rows.map(({ tablename }) => `"${tablename.replaceAll('"', '""')}"`).join(", ");
  await client.$executeRawUnsafe(`TRUNCATE TABLE ${tables} RESTART IDENTITY CASCADE`);
}

let sequence = 0;

/** Unique, readable values for test fixtures (emails, slugs). */
export function uniqueSuffix(): string {
  sequence += 1;
  return `${Date.now().toString(36)}${sequence.toString(36)}`;
}

export { applyMigrationsToTestDatabase } from "./migrate";
