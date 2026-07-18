/**
 * What this file does:
 * Handles moderation case list requests.
 *
 * What calls it:
 * `src/hooks/useModerationCases.ts` calls GET `/api/moderation` from the dashboard UI.
 *
 * What it calls:
 * Auth session parsing, moderation query validation, and `src/services/moderationService.ts`.
 *
 * Junior pitfall:
 * Building moderation filters in the UI and passing them straight to Prisma without a schema boundary.
 */

import { requireSession } from "@/lib/auth/session";
import { jsonResponse } from "@/lib/http/errors";
import { searchParamsToObject } from "@/lib/http/query";
import { withApiHandler } from "@/lib/http/withApiHandler";
import { moderationListQuerySchema } from "@/lib/validation/moderationSchemas";
import { listModerationCases } from "@/services/moderationService";

export const runtime = "nodejs";

export const GET = withApiHandler(async (request) => {
  const session = await requireSession(request);
  const filters = moderationListQuerySchema.parse(searchParamsToObject(request.url));

  // ⚠️ SENIOR NOTE: Moderation visibility is enforced in the service so future non-HTTP callers cannot bypass role checks.
  const result = await listModerationCases(session, filters);
  return jsonResponse(result);
});
