/**
 * Browser-safe public interface of the auth module. Import from client components only;
 * server code uses `@/modules/auth`.
 */
export { authClient } from "./infrastructure/auth-client";
export { AuthForm } from "./ui/auth-form";
export { SignOutButton } from "./ui/sign-out-button";
