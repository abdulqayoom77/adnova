import { describe, expect, it } from "vitest";
import { z } from "zod";

import { ErrorCode } from "@adnova/shared";

import { resolveRequestId } from "./request-id";
import { fail, internalError, ok } from "./response";
import { parseJsonBody, parseSearchParams } from "./validation";

function jsonRequest(body: string, headers: Record<string, string> = {}): Request {
  return new Request("http://localhost/api", {
    method: "POST",
    body,
    headers: { "content-type": "application/json", ...headers },
  });
}

describe("response envelope", () => {
  it("wraps successful data", async () => {
    const response = ok({ id: "1" }, { meta: { page: 1 } });
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ success: true, data: { id: "1" }, meta: { page: 1 } });
  });

  it("maps error codes to statuses", async () => {
    const response = fail(ErrorCode.FORBIDDEN, "nope", { requestId: "req-12345678" });
    expect(response.status).toBe(403);
    expect(await response.json()).toEqual({
      success: false,
      error: { code: "FORBIDDEN", message: "nope", requestId: "req-12345678" },
    });
  });

  it("never exposes internal details for 500s", async () => {
    const body = (await internalError("req-12345678").json()) as { error: { message: string } };
    expect(body.error.message).not.toMatch(/stack|sql|prisma/i);
  });
});

describe("parseJsonBody", () => {
  const schema = z.object({ name: z.string().min(2) });

  it("returns typed, validated data", async () => {
    await expect(parseJsonBody(jsonRequest('{"name":"Acme"}'), schema)).resolves.toEqual({
      name: "Acme",
    });
  });

  it("reports field-level validation details", async () => {
    await expect(parseJsonBody(jsonRequest('{"name":"A"}'), schema)).rejects.toMatchObject({
      code: "VALIDATION_ERROR",
      details: [{ path: "name", message: expect.any(String) as string }],
    });
  });

  it("rejects malformed JSON, wrong content types and oversized bodies", async () => {
    await expect(parseJsonBody(jsonRequest("{nope"), schema)).rejects.toMatchObject({
      code: "VALIDATION_ERROR",
    });
    await expect(
      parseJsonBody(jsonRequest('{"name":"Acme"}', { "content-type": "text/plain" }), schema),
    ).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
    await expect(
      parseJsonBody(jsonRequest('{"name":"Acme"}', { "content-length": "5000000" }), schema),
    ).rejects.toMatchObject({ message: "Request body is too large" });
  });
});

describe("parseSearchParams", () => {
  it("validates query strings", () => {
    const schema = z.object({ page: z.coerce.number().int().min(1) });
    expect(parseSearchParams("http://localhost/x?page=2", schema)).toEqual({ page: 2 });
    expect(() => parseSearchParams("http://localhost/x?page=0", schema)).toThrow();
  });
});

describe("resolveRequestId", () => {
  it("reuses safe inbound ids and replaces unsafe ones", () => {
    expect(resolveRequestId(new Headers({ "x-request-id": "abc-12345678" }))).toBe("abc-12345678");
    const replaced = resolveRequestId(new Headers({ "x-request-id": "<script>" }));
    expect(replaced).toMatch(/^[0-9a-f-]{36}$/);
  });
});
