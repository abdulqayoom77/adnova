import path from "node:path";

import { loadEnvConfig } from "@next/env";
import type { NextConfig } from "next";

import { securityHeaders } from "./src/lib/security/headers";

// Next.js always runs with apps/web as the working directory (pnpm scripts, Playwright).
const repositoryRoot = path.resolve(process.cwd(), "../..");

// The monorepo keeps one .env file at the repository root for local development.
// Deployed environments inject variables directly; a missing file is simply ignored.
// `forceReload` is required: Next.js has already loaded (empty) env files from apps/web
// and @next/env would otherwise return that cached result.
loadEnvConfig(repositoryRoot, process.env.NODE_ENV !== "production", console, true);

const isDevelopment = process.env.NODE_ENV !== "production";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  typedRoutes: true,
  outputFileTracingRoot: repositoryRoot,
  // Internal workspace packages ship TypeScript source; Next compiles them.
  transpilePackages: [
    "@adnova/config",
    "@adnova/database",
    "@adnova/logger",
    "@adnova/permissions",
    "@adnova/shared",
    "@adnova/validation",
  ],
  serverExternalPackages: ["pino", "pg", "@prisma/adapter-pg"],
  headers() {
    return Promise.resolve([{ source: "/:path*", headers: securityHeaders({ isDevelopment }) }]);
  },
};

export default nextConfig;
