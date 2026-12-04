/**
 * Public (server-side) interface of the auth module.
 * Browser code must import from `@/modules/auth/client` instead.
 */
export { getAuth } from "./infrastructure/better-auth";
export {
  getCurrentUser,
  requireActor,
  requireUserForPage,
  type CurrentUser,
} from "./infrastructure/session";
