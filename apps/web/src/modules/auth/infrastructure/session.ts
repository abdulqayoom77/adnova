import "server-only";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";

import { UnauthenticatedError, type Actor } from "@adnova/shared";

import { routes } from "@/lib/routes";

import { getAuth } from "./better-auth";

export interface CurrentUser {
  readonly id: string;
  readonly name: string;
  readonly email: string;
  readonly emailVerified: boolean;
  readonly image: string | null;
}

/**
 * Resolves the signed-in user from the session cookie, verified against the database.
 * Memoized per request with React `cache`, so layouts and pages share one lookup.
 */
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  // Read request headers first: this opts the route into dynamic rendering before any
  // server configuration (secrets, database) is touched, so builds never need runtime secrets.
  const requestHeaders = await headers();
  const session = await getAuth().api.getSession({ headers: requestHeaders });
  if (session === null) return null;
  const { user } = session;
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    emailVerified: user.emailVerified,
    image: user.image ?? null,
  };
});

/** For API handlers: throws `UnauthenticatedError` (→ 401) when there is no valid session. */
export async function requireActor(): Promise<Actor> {
  const user = await getCurrentUser();
  if (user === null) throw new UnauthenticatedError();
  return { userId: user.id };
}

/** For server components/pages: redirects to sign-in when there is no valid session. */
export async function requireUserForPage(returnTo: string = routes.app): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (user === null) {
    redirect(`${routes.signIn}?next=${encodeURIComponent(returnTo)}`);
  }
  return user;
}

/**
 * For API handlers that need the user's verified identity (email and its verification state),
 * not just the id. Throws `UnauthenticatedError` (→ 401) when there is no valid session.
 */
export async function requireUser(): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (user === null) throw new UnauthenticatedError();
  return user;
}
