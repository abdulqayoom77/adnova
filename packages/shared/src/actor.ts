/**
 * The authenticated principal performing an operation.
 *
 * Produced only by the auth module from a verified server-side session and passed
 * explicitly into application services. Services never read sessions or cookies
 * themselves, which keeps them framework-independent and easy to test.
 */
export interface Actor {
  readonly userId: string;
}
