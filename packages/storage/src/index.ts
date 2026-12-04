/**
 * Object storage boundary.
 *
 * Status: the *port* and key rules exist; the Cloudflare R2 (S3-compatible)
 * adapter is intentionally not implemented yet. It will be added together with
 * the assets module (signed uploads, MIME/size validation). Until then, nothing
 * in ADNOVA claims to store files.
 */

export interface SignedUrl {
  readonly url: string;
  readonly expiresAt: Date;
}

export interface CreateUploadUrlInput {
  readonly key: ObjectKey;
  readonly contentType: string;
  readonly maxSizeBytes: number;
  readonly expiresInSeconds: number;
}

export interface ObjectMetadata {
  readonly key: ObjectKey;
  readonly sizeBytes: number;
  readonly contentType: string | undefined;
}

/** Port implemented by infrastructure adapters (R2 in production, in-memory in tests). */
export interface ObjectStorage {
  createUploadUrl(input: CreateUploadUrlInput): Promise<SignedUrl>;
  createDownloadUrl(key: ObjectKey, expiresInSeconds: number): Promise<SignedUrl>;
  headObject(key: ObjectKey): Promise<ObjectMetadata | null>;
  deleteObject(key: ObjectKey): Promise<void>;
}

declare const objectKeyBrand: unique symbol;
/** A validated storage key. Only `buildObjectKey` can produce one. */
export type ObjectKey = string & { readonly [objectKeyBrand]: true };

export const OBJECT_CATEGORIES = ["uploads", "derivatives", "research", "exports"] as const;
export type ObjectCategory = (typeof OBJECT_CATEGORIES)[number];

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface BuildObjectKeyInput {
  readonly organizationId: string;
  readonly workspaceId: string;
  readonly category: ObjectCategory;
  /** Server-generated unique id (never user input) so keys are unguessable and collision-free. */
  readonly objectId: string;
  /** Original file name from the user; sanitized and used only as a readable suffix. */
  readonly fileName: string;
}

/** Strips paths, control characters and unsafe symbols from a user-supplied file name. */
export function sanitizeFileName(fileName: string): string {
  const base = fileName.split(/[\\/]/).pop() ?? "";
  const cleaned = base
    .normalize("NFKD")
    .replace(/[^\w.-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^[.-]+/, "")
    .slice(-120);
  return cleaned === "" ? "file" : cleaned.toLowerCase();
}

/**
 * Keys always start with the organization and workspace ids. Tenant prefixes make
 * lifecycle rules, exports and deletion per tenant straightforward, and keep one
 * tenant's objects from ever being addressed through another tenant's path.
 */
export function buildObjectKey(input: BuildObjectKeyInput): ObjectKey {
  for (const [label, value] of [
    ["organizationId", input.organizationId],
    ["workspaceId", input.workspaceId],
    ["objectId", input.objectId],
  ] as const) {
    if (!UUID.test(value)) throw new Error(`${label} must be a UUID`);
  }
  if (!(OBJECT_CATEGORIES as readonly string[]).includes(input.category)) {
    throw new Error("unknown object category");
  }
  return [
    "org",
    input.organizationId.toLowerCase(),
    "ws",
    input.workspaceId.toLowerCase(),
    input.category,
    `${input.objectId.toLowerCase()}-${sanitizeFileName(input.fileName)}`,
  ].join("/") as ObjectKey;
}

/** True if `key` belongs to the given organization — use before acting on client-supplied keys. */
export function isKeyOwnedByOrganization(key: string, organizationId: string): boolean {
  return key.startsWith(`org/${organizationId.toLowerCase()}/`);
}
