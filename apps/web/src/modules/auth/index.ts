/**
 * Public (server-side) interface of the auth module.
 * Browser code must import from `@/modules/auth/client` instead.
 */
export { EMAIL_VERIFICATION_REQUIRED, getAuth } from "./infrastructure/better-auth";
export {
  getCurrentUser,
  requireActor,
  requireUser,
  requireUserForPage,
  type CurrentUser,
} from "./infrastructure/session";
