import { getSessionCookie } from "better-auth/cookies";
import { NextResponse, type NextRequest } from "next/server";

import { REQUEST_ID_HEADER, resolveRequestId } from "@/lib/api/request-id";
import { AUTH_COOKIE_PREFIX, isProtectedPage, routes } from "@/lib/routes";

/**
 * Runs before every matched request:
 *  1. Assigns a correlation id (forwarded to handlers and returned to the client).
 *  2. Redirects visitors without a session cookie away from /app pages.
 *
 * Step 2 only checks that a cookie *exists*; it is not a security boundary. Server
 * components and API handlers always verify the session against the database.
 */
export function proxy(request: NextRequest): NextResponse {
  const requestId = resolveRequestId(request.headers);

  if (isProtectedPage(request.nextUrl.pathname)) {
    const sessionCookie = getSessionCookie(request, { cookiePrefix: AUTH_COOKIE_PREFIX });
    if (sessionCookie === null) {
      const signInUrl = new URL(routes.signIn, request.url);
      signInUrl.searchParams.set("next", `${request.nextUrl.pathname}${request.nextUrl.search}`);
      const redirect = NextResponse.redirect(signInUrl);
      redirect.headers.set(REQUEST_ID_HEADER, requestId);
      return redirect;
    }
  }

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set(REQUEST_ID_HEADER, requestId);
  const response = NextResponse.next({ request: { headers: requestHeaders } });
  response.headers.set(REQUEST_ID_HEADER, requestId);
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|icon.svg|robots.txt).*)"],
};
