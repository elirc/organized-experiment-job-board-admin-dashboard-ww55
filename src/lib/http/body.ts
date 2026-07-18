/**
 * What this file does:
 * Parses JSON request bodies and converts malformed transport input into 400 errors before Zod validation runs.
 *
 * What calls it:
 * API route handlers under `src/app/api/...` call `readJsonBody()` before `.parse()` on a Zod schema.
 *
 * What it calls:
 * `src/lib/http/errors.ts` to return a stable bad-request error for invalid JSON.
 *
 * Junior pitfall:
 * Calling `request.json()` directly everywhere and accidentally turning client JSON mistakes into server 500s.
 */

import { AppError } from "@/lib/http/errors";

export async function readJsonBody<T>(request: Request): Promise<T> {
  try {
    return (await request.json()) as T;
  } catch {
    // ⚠️ SENIOR NOTE: This keeps transport-level JSON failures separate from schema-level validation failures.
    throw new AppError("Request body must be valid JSON", 400, "INVALID_JSON");
  }
}
