/**
 * Route conventions.
 *
 *  - Public:         `/`, `/sign-in`, `/sign-up`, `/api/health*`, `/api/auth/*`.
 *  - Authenticated:  everything under `/app` (pages) and `/api/v1` (JSON APIs).
 *
 * `proxy.ts` performs a fast, cookie-presence redirect for `/app` pages. That check is
 * only a UX optimisation: the real authentication check happens server-side in the
 * `/app` layout and in every API handler (`requireActor`).
 */
export const routes = {
  home: "/",
  signIn: "/sign-in",
  signUp: "/sign-up",
  app: "/app",
  team: "/app/team",
  invite: "/invite",
} as const;

export const PROTECTED_PAGE_PREFIXES = ["/app"] as const;

/** Name prefix of Better Auth cookies; shared by the auth module and the proxy. */
export const AUTH_COOKIE_PREFIX = "adnova";

export function isProtectedPage(pathname: string): boolean {
  return PROTECTED_PAGE_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
}

/** Only same-site relative paths are accepted as post-login redirect targets. */
export function safeRedirectPath(candidate: string | null | undefined): string {
  if (
    candidate?.startsWith("/") !== true ||
    candidate.startsWith("//") ||
    candidate.includes("\\")
  ) {
    return routes.app;
  }
  return candidate;
}
