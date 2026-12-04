import path from "node:path";
import { fileURLToPath } from "node:url";

import { config as loadDotenv } from "dotenv";
import { defineConfig } from "prisma/config";

const here = path.dirname(fileURLToPath(import.meta.url));

// Prisma 7 no longer loads .env files automatically. The monorepo keeps a single
// root .env for local development; CI and production inject real environment variables.
loadDotenv({ path: path.resolve(here, "../../.env"), quiet: true });

export default defineConfig({
  schema: path.join(here, "prisma", "schema.prisma"),
  migrations: {
    path: path.join(here, "prisma", "migrations"),
    seed: "tsx prisma/seed.ts",
  },
  datasource: {
    // `prisma generate` and `prisma validate` do not connect, so the URL may be absent
    // there. Commands that connect (migrate, seed, studio) fail clearly without it.
    url: process.env.DATABASE_URL ?? "",
  },
});
