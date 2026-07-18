/**
 * What this file does:
 * Validates saved-search names and the filter JSON stored for each admin user.
 *
 * What calls it:
 * `src/app/api/saved-searches/route.ts` and `src/app/api/saved-searches/[searchId]/route.ts`.
 *
 * What it calls:
 * Zod and domain enum arrays from `src/types/domain.ts`.
 *
 * Junior pitfall:
 * Storing arbitrary filter JSON with no schema, making future search UI changes risky and hard to migrate.
 */

import { z } from "zod";
import { employmentTypes, jobPostingStatuses, moderationCaseStatuses } from "@/types/domain";

export const savedSearchFiltersSchema = z.object({
  q: z.string().trim().min(1).max(120).optional(),
  status: z.enum(jobPostingStatuses).optional(),
  companyId: z.string().uuid().optional(),
  location: z.string().trim().min(1).max(120).optional(),
  employmentType: z.enum(employmentTypes).optional(),
  moderationStatus: z.enum(moderationCaseStatuses).optional()
});

export const createSavedSearchSchema = z.object({
  name: z.string().trim().min(3).max(80),
  filters: savedSearchFiltersSchema
});

export const updateSavedSearchSchema = createSavedSearchSchema.partial().refine((data) => data.name || data.filters, {
  message: "At least one saved search field must be provided"
});

// ⚠️ SENIOR NOTE: Validating the JSON shape now prevents a later reporting feature from reading untrusted arbitrary keys as query filters.
export type CreateSavedSearchInput = z.infer<typeof createSavedSearchSchema>;
export type UpdateSavedSearchInput = z.infer<typeof updateSavedSearchSchema>;
