/**
 * What this file does:
 * Handles listing and creating the current admin's saved searches.
 *
 * What calls it:
 * `src/hooks/useSavedSearches.ts` calls GET and POST `/api/saved-searches`.
 *
 * What it calls:
 * Auth session parsing, saved-search Zod schemas, and `src/services/savedSearchService.ts`.
 *
 * Junior pitfall:
 * Accepting `ownerId` from the client instead of deriving ownership from the authenticated session.
 */

import { requireSession } from "@/lib/auth/session";
import { readJsonBody } from "@/lib/http/body";
import { jsonResponse } from "@/lib/http/errors";
import { withApiHandler } from "@/lib/http/withApiHandler";
import { createSavedSearchSchema } from "@/lib/validation/savedSearchSchemas";
import { createSavedSearch, listSavedSearches } from "@/services/savedSearchService";

export const runtime = "nodejs";

export const GET = withApiHandler(async (request) => {
  const session = await requireSession(request);

  // ⚠️ SENIOR NOTE: Saved searches are private by owner; the service uses `session.userId` as the only scope key.
  const savedSearches = await listSavedSearches(session);
  return jsonResponse({ savedSearches });
});

export const POST = withApiHandler(async (request) => {
  const session = await requireSession(request);
  const input = createSavedSearchSchema.parse(await readJsonBody(request));
  const savedSearch = await createSavedSearch(session, input);

  return jsonResponse({ savedSearch }, 201);
});
