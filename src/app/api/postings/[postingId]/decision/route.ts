/**
 * What this file does:
 * Handles approve, reject, and flag decisions for a single job posting.
 *
 * What calls it:
 * `src/hooks/usePostings.ts` posts to `/api/postings/:postingId/decision`.
 *
 * What it calls:
 * Auth session parsing, `postingDecisionSchema`, and `src/services/postingService.ts`.
 *
 * Junior pitfall:
 * Trusting the posted next status instead of accepting a command like APPROVE, REJECT, or FLAG and letting the service decide the next state.
 */

import { requireSession } from "@/lib/auth/session";
import { readJsonBody } from "@/lib/http/body";
import { jsonResponse } from "@/lib/http/errors";
import { withApiHandler } from "@/lib/http/withApiHandler";
import { postingDecisionSchema } from "@/lib/validation/postingSchemas";
import { decidePosting } from "@/services/postingService";

export const runtime = "nodejs";

type RouteContext = {
  params: Promise<{
    postingId: string;
  }>;
};

export const POST = withApiHandler<RouteContext>(async (request, context) => {
  const session = await requireSession(request);
  const input = postingDecisionSchema.parse(await readJsonBody(request));
  const { postingId } = await context.params;

  // ⚠️ SENIOR NOTE: `postingId` comes from the path, not the body, so clients cannot accidentally approve one posting while auditing another id.
  const result = await decidePosting(session, postingId, input);
  return jsonResponse(result);
});
