/**
 * What this file does:
 * Wraps saved-search CRUD calls with React Query.
 *
 * What calls it:
 * `src/components/dashboard/SavedSearchesPanel.tsx`.
 *
 * What it calls:
 * `src/hooks/apiClient.ts` and REST endpoints under `src/app/api/saved-searches`.
 *
 * Junior pitfall:
 * Treating saved searches as global admin data instead of private user-owned records.
 */

"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiFetch, type DashboardSession } from "@/hooks/apiClient";
import type { CreateSavedSearchInput, UpdateSavedSearchInput } from "@/lib/validation/savedSearchSchemas";
import type { SerializedSavedSearchRecord } from "@/types/api";

type SavedSearchListResponse = {
  savedSearches: SerializedSavedSearchRecord[];
};

export function useSavedSearches(session: DashboardSession) {
  return useQuery({
    queryKey: ["savedSearches", session.userId],
    queryFn: () => apiFetch<SavedSearchListResponse>("/api/saved-searches", { method: "GET" })
  });
}

export function useCreateSavedSearch(session: DashboardSession) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: CreateSavedSearchInput) => apiFetch("/api/saved-searches", { method: "POST", body: JSON.stringify(input) }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["savedSearches", session.userId] });
    }
  });
}

export function useUpdateSavedSearch(session: DashboardSession) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ searchId, input }: { searchId: string; input: UpdateSavedSearchInput }) =>
      apiFetch(`/api/saved-searches/${searchId}`, { method: "PATCH", body: JSON.stringify(input) }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["savedSearches", session.userId] });
    }
  });
}

export function useDeleteSavedSearch(session: DashboardSession) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (searchId: string) => apiFetch(`/api/saved-searches/${searchId}`, { method: "DELETE" }),
    onSuccess: () => {
      // ⚠️ SENIOR NOTE: The query key includes owner identity so one admin's mutation cannot evict another admin's cache in a shared browser session.
      void queryClient.invalidateQueries({ queryKey: ["savedSearches", session.userId] });
    }
  });
}
