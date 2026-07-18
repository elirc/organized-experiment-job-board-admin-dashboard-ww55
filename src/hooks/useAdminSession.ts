/**
 * What this file does:
 * Owns the dashboard's signed-session bootstrap and demo role switching workflow.
 *
 * What calls it:
 * `src/components/dashboard/AdminDashboard.tsx`.
 *
 * What it calls:
 * `src/hooks/apiClient.ts` and `src/app/api/session/route.ts`.
 *
 * Junior pitfall:
 * Keeping current-role UI state only in React and forgetting that the backend needs a real trusted session boundary.
 */

"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiFetch } from "@/hooks/apiClient";
import type { SessionResponse } from "@/types/api";
import type { UserRole } from "@/types/domain";

export function useAdminSession() {
  return useQuery({
    queryKey: ["adminSession"],
    queryFn: () => apiFetch<SessionResponse>("/api/session")
  });
}

export function useSetAdminSession() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (role: UserRole) =>
      apiFetch<SessionResponse>("/api/session", {
        method: "POST",
        body: JSON.stringify({ role })
      }),
    onSuccess: (response) => {
      queryClient.setQueryData(["adminSession"], response);
      void queryClient.invalidateQueries({ queryKey: ["postings"] });
      void queryClient.invalidateQueries({ queryKey: ["moderationCases"] });
      void queryClient.invalidateQueries({ queryKey: ["savedSearches"] });
    }
  });
}

export function useClearAdminSession() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: () =>
      apiFetch<SessionResponse>("/api/session", {
        method: "DELETE"
      }),
    onSuccess: (response) => {
      queryClient.setQueryData(["adminSession"], response);
      // ⚠️ SENIOR NOTE: Clearing the cookie must also clear cached protected data so the next user never sees stale records from a previous session.
      queryClient.removeQueries({ queryKey: ["postings"] });
      queryClient.removeQueries({ queryKey: ["moderationCases"] });
      queryClient.removeQueries({ queryKey: ["savedSearches"] });
    }
  });
}
