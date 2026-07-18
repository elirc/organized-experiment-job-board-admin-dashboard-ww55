/**
 * What this file does:
 * Wraps moderation case queries and resolution mutations with React Query.
 *
 * What calls it:
 * `src/components/dashboard/ModerationPanel.tsx`.
 *
 * What it calls:
 * `src/hooks/apiClient.ts` and REST endpoints under `src/app/api/moderation`.
 *
 * Junior pitfall:
 * Updating only the case cache after resolution while leaving related posting queue data stale.
 */

"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiFetch, type DashboardSession } from "@/hooks/apiClient";
import type { ResolveModerationCaseInput } from "@/lib/validation/moderationSchemas";
import type { ModerationListResponse } from "@/types/api";
import type { ModerationCaseStatus } from "@/types/domain";

export function useModerationCases(session: DashboardSession, status?: ModerationCaseStatus) {
  const query = status ? `?status=${status}` : "";

  return useQuery({
    queryKey: ["moderationCases", session.role, status ?? "ALL"],
    queryFn: () => apiFetch<ModerationListResponse>(`/api/moderation${query}`, { method: "GET" })
  });
}

export function useResolveModerationCase() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ caseId, input }: { caseId: string; input: ResolveModerationCaseInput }) =>
      apiFetch(`/api/moderation/${caseId}`, { method: "PATCH", body: JSON.stringify(input) }),
    onSuccess: () => {
      // ⚠️ SENIOR NOTE: Moderation resolution can change operational reporting, so every moderation list view gets invalidated.
      void queryClient.invalidateQueries({ queryKey: ["moderationCases"] });
      void queryClient.invalidateQueries({ queryKey: ["postings"] });
    }
  });
}
