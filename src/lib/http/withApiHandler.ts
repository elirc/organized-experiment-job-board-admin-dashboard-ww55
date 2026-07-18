/**
 * What this file does:
 * Wraps route handlers so every API endpoint gets the same error mapping behavior.
 *
 * What calls it:
 * All files under `src/app/api/.../route.ts` export handlers created by `withApiHandler()`.
 *
 * What it calls:
 * `src/lib/http/errors.ts` to turn thrown errors into HTTP responses.
 *
 * Junior pitfall:
 * Catching errors separately in each route and accidentally giving the same failure different status codes.
 */

import { errorToResponse } from "@/lib/http/errors";

export type ApiHandler<TContext = unknown> = (request: Request, context: TContext) => Promise<Response>;

export function withApiHandler<TContext>(handler: ApiHandler<TContext>) {
  return async (request: Request, context: TContext): Promise<Response> => {
    try {
      return await handler(request, context);
    } catch (error) {
      // ⚠️ SENIOR NOTE: This single catch point is what keeps validation, auth, and domain failures consistent across every REST endpoint.
      return errorToResponse(error);
    }
  };
}
