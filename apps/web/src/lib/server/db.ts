import "server-only";

import { getPrismaClient, type PrismaClient } from "@adnova/database";

import { getServerEnv } from "./env";

/** Shared Prisma client for the web server (cached across hot reloads). */
export function getDb(): PrismaClient {
  return getPrismaClient(getServerEnv().DATABASE_URL);
}
