/**
 * What this file does:
 * Handles job posting list and create requests.
 *
 * What calls it:
 * `src/hooks/usePostings.ts` calls GET and POST `/api/postings` from the dashboard UI.
 *
 * What it calls:
 * Auth session parsing, posting Zod schemas, and `src/services/postingService.ts`.
 *
 * Junior pitfall:
 * Putting approval rules here instead of keeping this route as a request boundary.
 */

import { requireSession } from "@/lib/auth/session";
import { readJsonBody } from "@/lib/http/body";
import { jsonResponse } from "@/lib/http/errors";
import { searchParamsToObject } from "@/lib/http/query";
import { withApiHandler } from "@/lib/http/withApiHandler";
import { createPostingSchema, postingListQuerySchema } from "@/lib/validation/postingSchemas";
import { createPosting, listPostingQueue } from "@/services/postingService";

export const runtime = "nodejs";

export const GET = withApiHandler(async (request) => {
  const session = await requireSession(request);
  const filters = postingListQuerySchema.parse(searchParamsToObject(request.url));

  // ⚠️ SENIOR NOTE: The route validates transport shape, while `listPostingQueue()` owns the role check and business access rule.
  const result = await listPostingQueue(session, filters);
  return jsonResponse(result);
});

export const POST = withApiHandler(async (request) => {
  const session = await requireSession(request);
  const input = createPostingSchema.parse(await readJsonBody(request));
  const posting = await createPosting(session, input);

  return jsonResponse({ posting }, 201);
});
