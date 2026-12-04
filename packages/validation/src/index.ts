import { z } from "zod";

/** Entity identifiers are UUIDs everywhere in ADNOVA. */
export const idSchema = z.uuid({ error: "must be a valid identifier" });

/** URL-safe slug: lowercase letters, digits and single hyphens, 2–48 chars. */
export const slugSchema = z
  .string()
  .trim()
  .min(2, { error: "must be at least 2 characters" })
  .max(48, { error: "must be at most 48 characters" })
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, {
    error: "may contain only lowercase letters, numbers and single hyphens",
  });

/** Human-readable names (organizations, workspaces, brands …). */
export const displayNameSchema = z
  .string()
  .trim()
  .min(2, { error: "must be at least 2 characters" })
  .max(80, { error: "must be at most 80 characters" });

export const sortOrderSchema = z.enum(["asc", "desc"]);

export const PAGINATION_DEFAULTS = { page: 1, limit: 20, maxLimit: 100 } as const;

/**
 * Query-string pagination contract: `?page=1&limit=20&search=…&sort=createdAt&order=desc`.
 * Values arrive as strings, so numbers are coerced and bounded.
 */
export const paginationQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(PAGINATION_DEFAULTS.page),
  limit: z.coerce
    .number()
    .int()
    .min(1)
    .max(PAGINATION_DEFAULTS.maxLimit)
    .default(PAGINATION_DEFAULTS.limit),
  search: z.string().trim().max(200).optional(),
  sort: z
    .string()
    .regex(/^[a-zA-Z][a-zA-Z0-9]*$/)
    .optional(),
  order: sortOrderSchema.default("desc"),
});

export type PaginationQuery = z.output<typeof paginationQuerySchema>;

export interface PageMeta {
  readonly page: number;
  readonly limit: number;
  readonly total: number;
  readonly totalPages: number;
}

export function toSkipTake(query: Pick<PaginationQuery, "page" | "limit">): {
  skip: number;
  take: number;
} {
  return { skip: (query.page - 1) * query.limit, take: query.limit };
}

export function buildPageMeta(
  query: Pick<PaginationQuery, "page" | "limit">,
  total: number,
): PageMeta {
  return {
    page: query.page,
    limit: query.limit,
    total,
    totalPages: total === 0 ? 0 : Math.ceil(total / query.limit),
  };
}
