import { ErrorCode, httpStatusByErrorCode, type ErrorDetail } from "@adnova/shared";

/** Response envelope shared by every /api/v1 endpoint. */
export interface ApiSuccess<TData, TMeta = Record<string, never>> {
  readonly success: true;
  readonly data: TData;
  readonly meta: TMeta;
}

export interface ApiFailure {
  readonly success: false;
  readonly error: {
    readonly code: ErrorCode;
    readonly message: string;
    readonly details?: readonly ErrorDetail[];
    readonly requestId?: string;
  };
}

export type ApiResponseBody<TData, TMeta = Record<string, never>> =
  ApiSuccess<TData, TMeta> | ApiFailure;

export interface OkOptions {
  readonly meta?: Readonly<Record<string, unknown>>;
  readonly status?: number;
  readonly headers?: HeadersInit;
}

export function ok(data: unknown, options: OkOptions = {}): Response {
  const body: ApiSuccess<unknown, Readonly<Record<string, unknown>>> = {
    success: true,
    data,
    meta: options.meta ?? {},
  };
  return Response.json(body, {
    status: options.status ?? 200,
    ...(options.headers === undefined ? {} : { headers: options.headers }),
  });
}

export function created(data: unknown, options: Omit<OkOptions, "status"> = {}): Response {
  return ok(data, { ...options, status: 201 });
}

export function noContent(): Response {
  return new Response(null, { status: 204 });
}

export function fail(
  code: ErrorCode,
  message: string,
  options: { details?: readonly ErrorDetail[]; requestId?: string; headers?: HeadersInit } = {},
): Response {
  const body: ApiFailure = {
    success: false,
    error: {
      code,
      message,
      ...(options.details !== undefined && options.details.length > 0
        ? { details: options.details }
        : {}),
      ...(options.requestId === undefined ? {} : { requestId: options.requestId }),
    },
  };
  return Response.json(body, {
    status: httpStatusByErrorCode[code],
    ...(options.headers === undefined ? {} : { headers: options.headers }),
  });
}

export const GENERIC_INTERNAL_ERROR_MESSAGE =
  "Something went wrong on our side. Please try again later.";

export function internalError(requestId: string): Response {
  return fail(ErrorCode.INTERNAL_ERROR, GENERIC_INTERNAL_ERROR_MESSAGE, { requestId });
}
