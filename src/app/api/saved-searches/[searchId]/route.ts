/**
 * What this file does:
 * Handles updating and deleting one saved search owned by the current admin.
 *
 * What calls it:
 * `src/hooks/useSavedSearches.ts` calls PATCH and DELETE `/api/saved-searches/:searchId`.
 *
 * What it calls:
 * Auth session parsing, saved-search Zod schemas, and `src/services/savedSearchService.ts`.
 *
 * Junior pitfall:
 * Loading a saved search by id only and forgetting the owner scope.
 */

import { requireSession } from "@/lib/auth/session";
import { readJsonBody } from "@/lib/http/body";
import { jsonResponse } from "@/lib/http/errors";
import { withApiHandler } from "@/lib/http/withApiHandler";
import { updateSavedSearchSchema } from "@/lib/validation/savedSearchSchemas";
import { deleteSavedSearch, updateSavedSearch } from "@/services/savedSearchService";

export const runtime = "nodejs";

type RouteContext = {
  params: Promise<{
    searchId: string;
  }>;
};

export const PATCH = withApiHandler<RouteContext>(async (request, context) => {
  const session = await requireSession(request);
  const input = updateSavedSearchSchema.parse(await readJsonBody(request));
  const { searchId } = await context.params;

  // ⚠️ SENIOR NOTE: The path id plus session owner forms the write boundary; no client-provided owner field is accepted.
  const savedSearch = await updateSavedSearch(session, searchId, input);
  return jsonResponse({ savedSearch });
});

export const DELETE = withApiHandler<RouteContext>(async (request, context) => {
  const session = await requireSession(request);
  const { searchId } = await context.params;
  await deleteSavedSearch(session, searchId);

  return jsonResponse({ ok: true });
});
