/**
 * What this file does:
 * Validates moderation case filters and resolution payloads.
 *
 * What calls it:
 * `src/app/api/moderation/route.ts` and `src/app/api/moderation/[caseId]/route.ts`.
 *
 * What it calls:
 * Zod and moderation enum arrays from `src/types/domain.ts`.
 *
 * Junior pitfall:
 * Treating moderation as free-form notes instead of a constrained operational workflow.
 */

import { z } from "zod";
import { moderationCaseStatuses, moderationReasons } from "@/types/domain";

export const moderationListQuerySchema = z.object({
  status: z.enum(moderationCaseStatuses).optional(),
  reason: z.enum(moderationReasons).optional(),
  assignedToId: z.string().uuid().optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(50).default(20)
});

export const resolveModerationCaseSchema = z.object({
  status: z.enum(["RESOLVED", "DISMISSED"]),
  resolutionNotes: z.string().trim().min(10).max(1000)
});

// ⚠️ SENIOR NOTE: Resolution is intentionally limited to terminal states here; reopening belongs in a separate command with its own audit semantics.
export type ModerationListQuery = z.infer<typeof moderationListQuerySchema>;
export type ResolveModerationCaseInput = z.infer<typeof resolveModerationCaseSchema>;
