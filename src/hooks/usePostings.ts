/**
 * What this file does:
 * Wraps posting queue queries and review-decision mutations with React Query.
 *
 * What calls it:
 * `src/components/dashboard/PostingQueue.tsx`.
 *
 * What it calls:
 * `src/hooks/apiClient.ts` and REST endpoints under `src/app/api/postings`.
 *
 * Junior pitfall:
 * Mutating the backend and forgetting to invalidate both the posting queue and moderation queue caches.
 */

"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiFetch, type DashboardSession } from "@/hooks/apiClient";
import type { PostingDecisionInput, PostingListQuery } from "@/lib/validation/postingSchemas";
import type { PostingListResponse } from "@/types/api";

function toQueryString(filters: Partial<PostingListQuery>): string {
  const params = new URLSearchParams();

  Object.entries(filters).forEach(([key, value]) => {
    if (value !== undefined && value !== "") {
      params.set(key, String(value));
    }
  });

  return params.toString();
}

export function usePostings(session: DashboardSession, filters: Partial<PostingListQuery>) {
  const query = toQueryString(filters);

  return useQuery({
    queryKey: ["postings", session.role, query],
    queryFn: () => apiFetch<PostingListResponse>(`/api/postings?${query}`, { method: "GET" })
  });
}

export function usePostingDecision() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ postingId, input }: { postingId: string; input: PostingDecisionInput }) =>
      apiFetch(`/api/postings/${postingId}/decision`, { method: "POST", body: JSON.stringify(input) }),
    onSuccess: () => {
      // ⚠️ SENIOR NOTE: A flag decision creates a moderation case, so both queues must refresh after this mutation.
      void queryClient.invalidateQueries({ queryKey: ["postings"] });
      void queryClient.invalidateQueries({ queryKey: ["moderationCases"] });
    }
  });
}
