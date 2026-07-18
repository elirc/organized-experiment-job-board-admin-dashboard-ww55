/**
 * What this file does:
 * Validates job posting list filters, create payloads, and review decisions before services run.
 *
 * What calls it:
 * `src/app/api/postings/route.ts` and `src/app/api/postings/[postingId]/decision/route.ts`.
 *
 * What it calls:
 * Zod schemas and domain enum arrays from `src/types/domain.ts`.
 *
 * Junior pitfall:
 * Validating only in React forms and leaving API clients free to bypass the rules.
 */

import { z } from "zod";
import { employmentTypes, jobPostingStatuses, moderationReasons } from "@/types/domain";

const optionalTrimmedString = z
  .string()
  .trim()
  .transform((value) => (value.length === 0 ? undefined : value))
  .optional();

export const postingListQuerySchema = z.object({
  q: optionalTrimmedString,
  status: z.enum(jobPostingStatuses).optional(),
  companyId: optionalTrimmedString,
  location: optionalTrimmedString,
  employmentType: z.enum(employmentTypes).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(50).default(20)
});

export const createPostingSchema = z
  .object({
    companyId: z.string().uuid(),
    title: z.string().trim().min(8).max(140),
    location: z.string().trim().min(2).max(120),
    employmentType: z.enum(employmentTypes),
    description: z.string().trim().min(80).max(8000),
    salaryMin: z.number().int().positive().optional(),
    salaryMax: z.number().int().positive().optional()
  })
  .refine((data) => !data.salaryMin || !data.salaryMax || data.salaryMax >= data.salaryMin, {
    message: "salaryMax must be greater than or equal to salaryMin",
    path: ["salaryMax"]
  });

const approveDecisionSchema = z.object({
  action: z.literal("APPROVE"),
  reason: z.string().trim().max(500).optional()
});

const rejectDecisionSchema = z.object({
  action: z.literal("REJECT"),
  reason: z.string().trim().min(10).max(1000)
});

const flagDecisionSchema = z.object({
  action: z.literal("FLAG"),
  moderationReason: z.enum(moderationReasons),
  notes: z.string().trim().min(10).max(1000)
});

// ⚠️ SENIOR NOTE: The discriminated union prevents "APPROVE with moderationReason" or "REJECT with no reason" payloads from slipping into service code.
export const postingDecisionSchema = z.discriminatedUnion("action", [
  approveDecisionSchema,
  rejectDecisionSchema,
  flagDecisionSchema
]);

export type PostingListQuery = z.infer<typeof postingListQuerySchema>;
export type CreatePostingInput = z.infer<typeof createPostingSchema>;
export type PostingDecisionInput = z.infer<typeof postingDecisionSchema>;
