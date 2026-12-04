import { createAuthClient } from "better-auth/react";

/** Browser auth client. Talks to `/api/auth/*` on the current origin and holds no secrets. */
export const authClient = createAuthClient();
