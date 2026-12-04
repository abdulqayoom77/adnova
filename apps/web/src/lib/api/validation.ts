import type { z } from "zod";

import { ValidationError, type ErrorDetail } from "@adnova/shared";

/** Requests with larger JSON bodies are rejected before parsing. */
export const MAX_JSON_BODY_BYTES = 1_000_000;

export function toErrorDetails(error: z.ZodError): ErrorDetail[] {
  return error.issues.map((issue) => ({
    path: issue.path.map(String).join(".") || "(root)",
    message: issue.message,
  }));
}

export function parseWithSchema<TSchema extends z.ZodType>(
  schema: TSchema,
  input: unknown,
): z.output<TSchema> {
  const result = schema.safeParse(input);
  if (!result.success) {
    throw new ValidationError(undefined, { details: toErrorDetails(result.error) });
  }
  return result.data;
}

export async function parseJsonBody<TSchema extends z.ZodType>(
  request: Request,
  schema: TSchema,
): Promise<z.output<TSchema>> {
  const contentType = request.headers.get("content-type") ?? "";
  if (!contentType.toLowerCase().includes("application/json")) {
    throw new ValidationError("Expected an application/json request body");
  }
  const declaredLength = Number(request.headers.get("content-length") ?? "0");
  if (declaredLength > MAX_JSON_BODY_BYTES) {
    throw new ValidationError("Request body is too large");
  }

  const text = await request.text();
  if (text.length > MAX_JSON_BODY_BYTES) {
    throw new ValidationError("Request body is too large");
  }

  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    throw new ValidationError("Request body is not valid JSON");
  }
  return parseWithSchema(schema, body);
}

export function parseSearchParams<TSchema extends z.ZodType>(
  url: string | URL,
  schema: TSchema,
): z.output<TSchema> {
  const params = new URL(url).searchParams;
  return parseWithSchema(schema, Object.fromEntries(params.entries()));
}
