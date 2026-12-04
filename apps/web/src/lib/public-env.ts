import { loadPublicEnv, type PublicEnv } from "@adnova/config";

let cached: PublicEnv | undefined;

/**
 * Browser-safe configuration. Each variable must be referenced literally
 * (`process.env.NEXT_PUBLIC_…`) so Next.js can inline it at build time.
 */
export function getPublicEnv(): PublicEnv {
  cached ??= loadPublicEnv({
    NEXT_PUBLIC_APP_URL: process.env.NEXT_PUBLIC_APP_URL,
  });
  return cached;
}
