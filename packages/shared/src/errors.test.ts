import { describe, expect, it } from "vitest";

import {
  AppError,
  ErrorCode,
  ForbiddenError,
  NotFoundError,
  ValidationError,
  isAppError,
} from "./errors";

describe("AppError", () => {
  it("maps error codes to HTTP status codes", () => {
    expect(new ValidationError().httpStatus).toBe(422);
    expect(new ForbiddenError().httpStatus).toBe(403);
    expect(new NotFoundError().httpStatus).toBe(404);
  });

  it("keeps the concrete class name and code", () => {
    const error = new NotFoundError("Workspace not found");
    expect(error.name).toBe("NotFoundError");
    expect(error.code).toBe(ErrorCode.RESOURCE_NOT_FOUND);
    expect(error.message).toBe("Workspace not found");
  });

  it("carries validation details", () => {
    const error = new ValidationError(undefined, {
      details: [{ path: "name", message: "Required" }],
    });
    expect(error.details).toEqual([{ path: "name", message: "Required" }]);
  });

  it("identifies application errors", () => {
    expect(isAppError(new AppError(ErrorCode.CONFLICT, "x"))).toBe(true);
    expect(isAppError(new Error("x"))).toBe(false);
    expect(isAppError("x")).toBe(false);
  });
});
