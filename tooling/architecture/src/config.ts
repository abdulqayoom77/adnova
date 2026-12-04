/**
 * Architecture rule configuration. Every exception carries its reason; add new ones
 * only with a reason a reviewer can check. See docs/architecture/module-rules.md.
 */

export interface AllowEntry {
  readonly glob: string;
  readonly reason: string;
}

/** Files allowed to read `process.env`. Everything else receives validated config. */
export const ENV_ACCESS_ALLOWED: readonly AllowEntry[] = [
  {
    glob: "apps/web/src/lib/server/env.ts",
    reason: "the web server's single configuration boundary",
  },
  {
    glob: "apps/web/src/lib/public-env.ts",
    reason: "NEXT_PUBLIC_* must be read as literal process.env.X for build-time inlining",
  },
  {
    glob: "apps/web/src/instrumentation.ts",
    reason: "NEXT_RUNTIME is set by Next.js itself, not by deployment config",
  },
  { glob: "apps/worker/src/index.ts", reason: "the worker's single configuration boundary" },
  { glob: "**/*.config.ts", reason: "build and test tool configuration" },
  { glob: "vitest.shared.ts", reason: "test tool configuration" },
  { glob: "packages/database/prisma/seed.ts", reason: "development-only seed script" },
  { glob: "packages/database/src/testing/**", reason: "test harness (validated by loadTestEnv)" },
  { glob: "tooling/**", reason: "developer tooling, never shipped" },
];

/** Packages a domain layer may import: pure, framework-free code only. */
export const DOMAIN_ALLOWED_PACKAGES: readonly string[] = [
  "zod",
  "@adnova/permissions",
  "@adnova/shared",
  "@adnova/validation",
];

/** Packages an application layer must not import (it talks to the world through ports). */
export const APPLICATION_FORBIDDEN_PACKAGES: readonly string[] = [
  "@adnova/database",
  "@adnova/queue",
  "@adnova/logger",
  "@prisma/client",
  "@prisma/adapter-pg",
  "pg",
  "bullmq",
  "ioredis",
  "next",
  "react",
  "react-dom",
  "better-auth",
  "server-only",
];

/** Data-access packages that presentation code (pages, components, module UI) must not import. */
export const PRESENTATION_FORBIDDEN_PACKAGES: readonly string[] = [
  "@adnova/database",
  "@adnova/queue",
  "@prisma/client",
  "@prisma/adapter-pg",
  "pg",
  "bullmq",
  "ioredis",
];

/** Packages that must never reach a client ("use client") bundle. */
export const CLIENT_FORBIDDEN_PACKAGES: readonly string[] = [
  "server-only",
  "@adnova/database",
  "@adnova/logger",
  "@adnova/queue",
  "@adnova/config",
  "@prisma/client",
  "@prisma/adapter-pg",
  "pg",
  "bullmq",
  "ioredis",
  "pino",
];

/** Specific server-only specifiers (package subpaths) forbidden in client components. */
export const CLIENT_FORBIDDEN_SPECIFIERS: readonly string[] = [
  "next/headers",
  "next/server",
  "better-auth",
  "better-auth/next-js",
  "better-auth/adapters/prisma",
];

/** Node.js built-ins (bare or `node:` prefixed) are server-only as well. */
export const NODE_BUILTINS: readonly string[] = [
  "assert",
  "buffer",
  "child_process",
  "crypto",
  "dns",
  "events",
  "fs",
  "http",
  "https",
  "net",
  "os",
  "path",
  "process",
  "stream",
  "tls",
  "url",
  "util",
  "worker_threads",
  "zlib",
];

/** Web paths treated as presentation: route files, shared components and module UI. */
export const PRESENTATION_GLOBS: readonly string[] = [
  "apps/web/src/app/**",
  "apps/web/src/components/**",
  "apps/web/src/modules/*/ui/**",
];

/** Server-only directories: every non-test file must `import "server-only"`. */
export const SERVER_ONLY_GLOBS: readonly string[] = [
  "apps/web/src/lib/server/**",
  "apps/web/src/modules/*/infrastructure/**",
];

/** Files the checker reads, beyond JavaScript/TypeScript sources, for the public-env rule. */
export const PUBLIC_ENV_SCAN_FILES: readonly string[] = [
  ".env.example",
  ".github/**/*.yml",
  ".github/**/*.yaml",
  "turbo.json",
  "**/package.json",
];

/** Migrations: scanned for destructive statements (rule `migration-safety`). */
export const MIGRATION_GLOBS: readonly string[] = [
  "packages/database/prisma/migrations/*/migration.sql",
];

/** Presentation code that must use design tokens instead of raw colours. */
export const DESIGN_TOKEN_GLOBS: readonly string[] = [
  "apps/web/src/app/**/*.tsx",
  "apps/web/src/components/**/*.tsx",
  "apps/web/src/modules/*/ui/**/*.tsx",
];

/** Files allowed to use literal colours. */
export const DESIGN_TOKEN_EXCEPTIONS: readonly AllowEntry[] = [
  {
    glob: "apps/web/src/app/global-error.tsx",
    reason:
      "replaces the root layout when it crashes, so the stylesheet and its tokens may be missing",
  },
  {
    glob: "apps/web/src/app/layout.tsx",
    reason: "viewport themeColor is a browser meta value and cannot reference CSS variables",
  },
];
