import { z } from "zod";

/*
 * Environment schemas, split by where the values may be used:
 *
 *  - publicEnvSchema      → safe to ship to the browser (NEXT_PUBLIC_*).
 *  - webServerEnvSchema   → Next.js server runtime only.
 *  - workerEnvSchema      → background worker process only.
 *  - testEnvSchema        → automated tests only.
 */

const nodeEnv = z.enum(["development", "test", "production"]).default("development");
const logLevel = z.enum(["fatal", "error", "warn", "info", "debug", "trace"]).default("info");

const postgresUrl = z
  .url({ protocol: /^postgres(ql)?$/, error: "must be a postgresql:// connection URL" })
  .describe("PostgreSQL connection URL");

const redisUrl = z.url({ protocol: /^rediss?$/, error: "must be a redis:// or rediss:// URL" });

const httpUrl = z.url({ protocol: /^https?$/, error: "must be an http(s) URL" });

/** Optional S3-compatible object storage (Cloudflare R2). All-or-nothing. */
const storageShape = {
  STORAGE_ACCOUNT_ID: z.string().optional(),
  STORAGE_ACCESS_KEY_ID: z.string().optional(),
  STORAGE_SECRET_ACCESS_KEY: z.string().optional(),
  STORAGE_BUCKET: z.string().optional(),
};

type StorageFields = { [K in keyof typeof storageShape]?: string | undefined };

function refineStorage(value: StorageFields, ctx: z.RefinementCtx): void {
  const keys = Object.keys(storageShape) as (keyof typeof storageShape)[];
  const provided = keys.filter((key) => value[key] !== undefined);
  if (provided.length > 0 && provided.length < keys.length) {
    for (const key of keys.filter((k) => value[k] === undefined)) {
      ctx.addIssue({
        code: "custom",
        path: [key],
        message: "is required when any STORAGE_* variable is set",
      });
    }
  }
}

/**
 * Outbound email (ADR 0007). `EMAIL_PROVIDER` picks the adapter in the web composition root:
 *  - `disabled` (default): nothing is sent; invitations are delivered by copy link only.
 *  - `dev-outbox`: rendered emails are written to a local folder. Never allowed in production.
 *  - `resend`: sent through Resend; needs `RESEND_API_KEY` and an `EMAIL_FROM` on a verified domain.
 */
export const EMAIL_PROVIDERS = ["disabled", "dev-outbox", "resend"] as const;
export type EmailProvider = (typeof EMAIL_PROVIDERS)[number];

const emailShape = {
  EMAIL_PROVIDER: z.enum(EMAIL_PROVIDERS).default("disabled"),
  EMAIL_FROM: z.string().trim().min(3).max(320).optional(),
  RESEND_API_KEY: z.string().trim().min(1).optional(),
  DEV_OUTBOX_DIR: z.string().trim().min(1).default(".dev-outbox"),
};

interface EmailFields {
  readonly NODE_ENV: string;
  readonly EMAIL_PROVIDER: EmailProvider;
  readonly EMAIL_FROM?: string | undefined;
  readonly RESEND_API_KEY?: string | undefined;
}

function refineEmail(value: EmailFields, ctx: z.RefinementCtx): void {
  if (value.EMAIL_PROVIDER === "dev-outbox" && value.NODE_ENV === "production") {
    ctx.addIssue({
      code: "custom",
      path: ["EMAIL_PROVIDER"],
      message: '"dev-outbox" writes emails to local disk and is not allowed in production',
    });
  }
  if (value.EMAIL_PROVIDER === "resend") {
    for (const key of ["RESEND_API_KEY", "EMAIL_FROM"] as const) {
      if (value[key] === undefined) {
        ctx.addIssue({
          code: "custom",
          path: [key],
          message: 'is required when EMAIL_PROVIDER is "resend"',
        });
      }
    }
  }
}

export const publicEnvSchema = z.object({
  NEXT_PUBLIC_APP_URL: httpUrl,
});

export const webServerEnvSchema = z
  .object({
    NODE_ENV: nodeEnv,
    LOG_LEVEL: logLevel,
    APP_URL: httpUrl,
    DATABASE_URL: postgresUrl,
    AUTH_SECRET: z.string({ error: "is required" }).min(32, {
      error: "must be at least 32 characters (generate with `openssl rand -base64 32`)",
    }),
    REDIS_URL: redisUrl.optional(),
    SENTRY_DSN: z.url().optional(),
    ...storageShape,
    ...emailShape,
  })
  .superRefine((value, ctx) => {
    refineStorage(value, ctx);
    refineEmail(value, ctx);
  });

export const workerEnvSchema = z
  .object({
    NODE_ENV: nodeEnv,
    LOG_LEVEL: logLevel,
    DATABASE_URL: postgresUrl,
    REDIS_URL: redisUrl,
    WORKER_CONCURRENCY: z.coerce.number().int().min(1).max(64).default(5),
    WORKER_HEALTH_PORT: z.coerce.number().int().min(1).max(65_535).default(3001),
    SENTRY_DSN: z.url().optional(),
    ...storageShape,
  })
  .superRefine(refineStorage);

/**
 * Tests must never touch a non-test database. The database name has to contain
 * "test" — a cheap, effective guard against pointing the suite at real data.
 */
export const testEnvSchema = z.object({
  TEST_DATABASE_URL: postgresUrl.refine(
    (value) => {
      const databaseName = new URL(value).pathname.replace(/^\//, "");
      return /test/i.test(databaseName);
    },
    { error: 'database name must contain "test" to protect non-test data' },
  ),
});

export type PublicEnv = z.output<typeof publicEnvSchema>;
export type WebServerEnv = z.output<typeof webServerEnvSchema>;
export type WorkerEnv = z.output<typeof workerEnvSchema>;
export type TestEnv = z.output<typeof testEnvSchema>;
