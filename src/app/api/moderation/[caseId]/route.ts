/**
 * What this file does:
 * Handles terminal moderation-case resolution requests.
 *
 * What calls it:
 * `src/hooks/useModerationCases.ts` patches `/api/moderation/:caseId`.
 *
 * What it calls:
 * Auth session parsing, `resolveModerationCaseSchema`, and `src/services/moderationService.ts`.
 *
 * Junior pitfall:
 * Allowing clients to PATCH arbitrary case fields instead of exposing one explicit workflow command.
 */

import { requireSession } from "@/lib/auth/session";
import { readJsonBody } from "@/lib/http/body";
import { jsonResponse } from "@/lib/http/errors";
import { withApiHandler } from "@/lib/http/withApiHandler";
import { resolveModerationCaseSchema } from "@/lib/validation/moderationSchemas";
import { resolveModerationCase } from "@/services/moderationService";

export const runtime = "nodejs";

type RouteContext = {
  params: Promise<{
    caseId: string;
  }>;
};

export const PATCH = withApiHandler<RouteContext>(async (request, context) => {
  const session = await requireSession(request);
  const input = resolveModerationCaseSchema.parse(await readJsonBody(request));
  const { caseId } = await context.params;

  // ⚠️ SENIOR NOTE: The service rejects terminal-to-terminal updates, which protects audit history from being rewritten.
  const moderationCase = await resolveModerationCase(session, caseId, input);
  return jsonResponse({ moderationCase });
});
