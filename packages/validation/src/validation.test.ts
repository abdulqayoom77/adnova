import { describe, expect, it } from "vitest";

import {
  buildPageMeta,
  displayNameSchema,
  idSchema,
  paginationQuerySchema,
  slugSchema,
  toSkipTake,
} from "./index";

describe("paginationQuerySchema", () => {
  it("applies defaults", () => {
    expect(paginationQuerySchema.parse({})).toEqual({ page: 1, limit: 20, order: "desc" });
  });

  it("coerces query-string numbers", () => {
    const parsed = paginationQuerySchema.parse({ page: "3", limit: "50", order: "asc" });
    expect(parsed).toMatchObject({ page: 3, limit: 50, order: "asc" });
  });

  it("rejects out-of-range and unsafe values", () => {
    expect(paginationQuerySchema.safeParse({ limit: "1000" }).success).toBe(false);
    expect(paginationQuerySchema.safeParse({ page: "0" }).success).toBe(false);
    expect(paginationQuerySchema.safeParse({ sort: "name; DROP TABLE" }).success).toBe(false);
  });
});

describe("page helpers", () => {
  it("converts pages to skip/take", () => {
    expect(toSkipTake({ page: 3, limit: 20 })).toEqual({ skip: 40, take: 20 });
  });

  it("computes page metadata", () => {
    expect(buildPageMeta({ page: 1, limit: 20 }, 45)).toEqual({
      page: 1,
      limit: 20,
      total: 45,
      totalPages: 3,
    });
    expect(buildPageMeta({ page: 1, limit: 20 }, 0).totalPages).toBe(0);
  });
});

describe("primitive schemas", () => {
  it("validates slugs", () => {
    expect(slugSchema.safeParse("acme-studio").success).toBe(true);
    expect(slugSchema.safeParse("Acme Studio").success).toBe(false);
    expect(slugSchema.safeParse("acme--studio").success).toBe(false);
  });

  it("validates identifiers and names", () => {
    expect(idSchema.safeParse("4b6f1f84-5d0e-4c8b-9f5e-2f1c6a0b9d11").success).toBe(true);
    expect(idSchema.safeParse("123").success).toBe(false);
    expect(displayNameSchema.parse("  Acme  ")).toBe("Acme");
  });
});
