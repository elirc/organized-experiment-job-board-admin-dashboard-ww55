/**
 * What this file does:
 * Converts known domain, auth, and validation failures into stable HTTP responses.
 *
 * What calls it:
 * `src/lib/http/withApiHandler.ts` calls `errorToResponse()` for every API route.
 *
 * What it calls:
 * Zod's error formatter when a request fails validation at the schema boundary.
 *
 * Junior pitfall:
 * Returning raw thrown errors to clients, which leaks internals and makes frontend error handling unreliable.
 */

import { ZodError } from "zod";

export class AppError extends Error {
  constructor(
    message: string,
    public readonly statusCode: number,
    public readonly code: string,
    public readonly details?: unknown
  ) {
    super(message);
  }
}

export class UnauthorizedError extends AppError {
  constructor(message = "Authentication is required") {
    super(message, 401, "UNAUTHORIZED");
  }
}

export class ForbiddenError extends AppError {
  constructor(message = "You do not have permission to perform this action") {
    super(message, 403, "FORBIDDEN");
  }
}

export class NotFoundError extends AppError {
  constructor(message = "Resource not found") {
    super(message, 404, "NOT_FOUND");
  }
}

export class InvalidStateTransitionError extends AppError {
  constructor(message: string) {
    super(message, 409, "INVALID_STATE_TRANSITION");
  }
}

export function jsonResponse<T>(data: T, status = 200): Response {
  return Response.json(data, { status });
}

export function errorToResponse(error: unknown): Response {
  if (error instanceof ZodError) {
    return jsonResponse(
      {
        error: {
          code: "VALIDATION_ERROR",
          message: "Request validation failed",
          details: error.flatten()
        }
      },
      400
    );
  }

  if (error instanceof AppError) {
    return jsonResponse(
      {
        error: {
          code: error.code,
          message: error.message,
          details: error.details
        }
      },
      error.statusCode
    );
  }

  // ⚠️ SENIOR NOTE: Unknown errors are logged server-side but mapped to a generic 500 so clients never see stack traces or database details.
  console.error(error);
  return jsonResponse(
    {
      error: {
        code: "INTERNAL_SERVER_ERROR",
        message: "Something went wrong"
      }
    },
    500
  );
}
