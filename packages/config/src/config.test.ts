import { describe, expect, it } from "vitest";

import {
  EnvValidationError,
  assertNoSecretsInPublicEnv,
  loadLoggingEnv,
  loadTestEnv,
  loadWebServerEnv,
  loadWorkerEnv,
} from "./index";

const validWebEnv = {
  APP_URL: "http://localhost:3000",
  DATABASE_URL: "postgresql://adnova:adnova@localhost:5432/adnova",
  AUTH_SECRET: "a".repeat(32),
};

describe("loadWebServerEnv", () => {
  it("parses a valid environment and applies defaults", () => {
    const env = loadWebServerEnv(validWebEnv);
    expect(env.NODE_ENV).toBe("development");
    expect(env.LOG_LEVEL).toBe("info");
    expect(env.REDIS_URL).toBeUndefined();
  });

  it("treats blank values as missing and reports names without values", () => {
    const secret = "super-secret-value-that-must-not-leak";
    const attempt = () =>
      loadWebServerEnv({ ...validWebEnv, AUTH_SECRET: "  ", DATABASE_URL: secret });

    expect(attempt).toThrow(EnvValidationError);
    try {
      attempt();
    } catch (error) {
      const message = (error as Error).message;
      expect(message).toContain("AUTH_SECRET");
      expect(message).toContain("DATABASE_URL");
      expect(message).not.toContain(secret);
    }
  });

  it("rejects a short AUTH_SECRET", () => {
    expect(() => loadWebServerEnv({ ...validWebEnv, AUTH_SECRET: "short" })).toThrow(/AUTH_SECRET/);
  });

  it("requires every storage variable once any is set", () => {
    expect(() => loadWebServerEnv({ ...validWebEnv, STORAGE_BUCKET: "media" })).toThrow(
      /STORAGE_ACCESS_KEY_ID/,
    );
  });
});

describe("loadWorkerEnv", () => {
  it("requires REDIS_URL and coerces numeric settings", () => {
    expect(() => loadWorkerEnv({ DATABASE_URL: validWebEnv.DATABASE_URL })).toThrow(/REDIS_URL/);

    const env = loadWorkerEnv({
      DATABASE_URL: validWebEnv.DATABASE_URL,
      REDIS_URL: "redis://localhost:6379",
      WORKER_CONCURRENCY: "8",
    });
    expect(env.WORKER_CONCURRENCY).toBe(8);
    expect(env.WORKER_HEALTH_PORT).toBe(3001);
  });
});

describe("loadTestEnv", () => {
  it("refuses databases whose name does not contain 'test'", () => {
    expect(() =>
      loadTestEnv({ TEST_DATABASE_URL: "postgresql://u:p@localhost:5432/adnova" }),
    ).toThrow(/test/);
    expect(
      loadTestEnv({ TEST_DATABASE_URL: "postgresql://u:p@localhost:5432/adnova_test" })
        .TEST_DATABASE_URL,
    ).toContain("adnova_test");
  });
});

describe("assertNoSecretsInPublicEnv", () => {
  it("blocks secret-looking NEXT_PUBLIC_ variables", () => {
    expect(() => {
      assertNoSecretsInPublicEnv({ NEXT_PUBLIC_STRIPE_SECRET_KEY: "x" });
    }).toThrow(/NEXT_PUBLIC_STRIPE_SECRET_KEY/);
    expect(() => {
      assertNoSecretsInPublicEnv({ NEXT_PUBLIC_APP_URL: "x" });
    }).not.toThrow();
  });
});

describe("loadLoggingEnv", () => {
  it("accepts valid values", () => {
    expect(loadLoggingEnv({ LOG_LEVEL: "debug", NODE_ENV: "production" })).toEqual({
      LOG_LEVEL: "debug",
      NODE_ENV: "production",
    });
  });

  it("falls back to defaults instead of throwing", () => {
    expect(loadLoggingEnv({ LOG_LEVEL: "loud", NODE_ENV: undefined })).toEqual({
      LOG_LEVEL: "info",
      NODE_ENV: "development",
    });
  });
});

describe("email configuration", () => {
  it("defaults to disabled delivery so the app works without a provider", () => {
    const env = loadWebServerEnv(validWebEnv);
    expect(env.EMAIL_PROVIDER).toBe("disabled");
    expect(env.DEV_OUTBOX_DIR).toBe(".dev-outbox");
  });

  it("allows the dev outbox outside production", () => {
    expect(loadWebServerEnv({ ...validWebEnv, EMAIL_PROVIDER: "dev-outbox" }).EMAIL_PROVIDER).toBe(
      "dev-outbox",
    );
  });

  it("refuses the dev outbox in production", () => {
    expect(() =>
      loadWebServerEnv({ ...validWebEnv, NODE_ENV: "production", EMAIL_PROVIDER: "dev-outbox" }),
    ).toThrow(/EMAIL_PROVIDER: "dev-outbox" .* not allowed in production/);
  });

  it("requires an API key and sender for Resend, without echoing values", () => {
    const attempt = () =>
      loadWebServerEnv({ ...validWebEnv, EMAIL_PROVIDER: "resend", EMAIL_FROM: "a@b.example" });
    expect(attempt).toThrow(/RESEND_API_KEY/);

    const key = "re_very_secret_key_value";
    expect(() =>
      loadWebServerEnv({ ...validWebEnv, EMAIL_PROVIDER: "resend", RESEND_API_KEY: key }),
    ).toThrow(/EMAIL_FROM/);
    try {
      loadWebServerEnv({ ...validWebEnv, EMAIL_PROVIDER: "resend", RESEND_API_KEY: key });
    } catch (error) {
      expect((error as Error).message).not.toContain(key);
    }
  });

  it("accepts a complete Resend configuration in production", () => {
    const env = loadWebServerEnv({
      ...validWebEnv,
      NODE_ENV: "production",
      APP_URL: "https://adnova.vercel.app",
      EMAIL_PROVIDER: "resend",
      RESEND_API_KEY: "re_key",
      EMAIL_FROM: "ADNOVA <team@mail.example.com>",
    });
    expect(env.EMAIL_PROVIDER).toBe("resend");
  });

  it("rejects unknown providers", () => {
    expect(() => loadWebServerEnv({ ...validWebEnv, EMAIL_PROVIDER: "smtp" })).toThrow(
      /EMAIL_PROVIDER/,
    );
  });
});
