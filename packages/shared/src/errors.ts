/**
 * Application error model shared by every layer.
 *
 * Domain and application code throw `AppError` subclasses; the presentation layer
 * (API route handlers, server actions) translates them into HTTP responses.
 * Anything that is *not* an `AppError` is treated as an unexpected internal failure
 * and is never shown to end users.
 */

export const ErrorCode = {
  VALIDATION_ERROR: "VALIDATION_ERROR",
  UNAUTHENTICATED: "UNAUTHENTICATED",
  FORBIDDEN: "FORBIDDEN",
  RESOURCE_NOT_FOUND: "RESOURCE_NOT_FOUND",
  CONFLICT: "CONFLICT",
  RATE_LIMITED: "RATE_LIMITED",
  INTERNAL_ERROR: "INTERNAL_ERROR",
} as const;

export type ErrorCode = (typeof ErrorCode)[keyof typeof ErrorCode];

export const httpStatusByErrorCode: Readonly<Record<ErrorCode, number>> = {
  VALIDATION_ERROR: 422,
  UNAUTHENTICATED: 401,
  FORBIDDEN: 403,
  RESOURCE_NOT_FOUND: 404,
  CONFLICT: 409,
  RATE_LIMITED: 429,
  INTERNAL_ERROR: 500,
};

export interface ErrorDetail {
  readonly path: string;
  readonly message: string;
}

export interface AppErrorOptions {
  readonly details?: readonly ErrorDetail[];
  readonly cause?: unknown;
}

export class AppError extends Error {
  readonly code: ErrorCode;
  readonly details: readonly ErrorDetail[];

  constructor(code: ErrorCode, message: string, options: AppErrorOptions = {}) {
    super(message, options.cause === undefined ? undefined : { cause: options.cause });
    this.name = new.target.name;
    this.code = code;
    this.details = options.details ?? [];
  }

  get httpStatus(): number {
    return httpStatusByErrorCode[this.code];
  }
}

export class ValidationError extends AppError {
  constructor(message = "The supplied input is invalid", options: AppErrorOptions = {}) {
    super(ErrorCode.VALIDATION_ERROR, message, options);
  }
}

export class UnauthenticatedError extends AppError {
  constructor(message = "Authentication is required", options: AppErrorOptions = {}) {
    super(ErrorCode.UNAUTHENTICATED, message, options);
  }
}

export class ForbiddenError extends AppError {
  constructor(
    message = "You do not have permission to perform this action",
    options: AppErrorOptions = {},
  ) {
    super(ErrorCode.FORBIDDEN, message, options);
  }
}

/**
 * Use for resources that do not exist *or* that the caller may not know exist.
 * Returning 404 instead of 403 for other tenants' resources avoids leaking their existence.
 */
export class NotFoundError extends AppError {
  constructor(message = "The requested resource was not found", options: AppErrorOptions = {}) {
    super(ErrorCode.RESOURCE_NOT_FOUND, message, options);
  }
}

export class ConflictError extends AppError {
  constructor(message = "The request conflicts with existing data", options: AppErrorOptions = {}) {
    super(ErrorCode.CONFLICT, message, options);
  }
}

export function isAppError(error: unknown): error is AppError {
  return error instanceof AppError;
}
