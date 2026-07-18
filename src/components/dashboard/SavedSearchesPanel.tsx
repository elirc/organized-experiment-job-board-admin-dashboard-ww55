/**
 * What this file does:
 * Renders private saved searches and creates/deletes saved filters for the current admin.
 *
 * What calls it:
 * `src/components/dashboard/AdminDashboard.tsx`.
 *
 * What it calls:
 * `src/hooks/useSavedSearches.ts` for owner-scoped saved-search reads and writes.
 *
 * Junior pitfall:
 * Sending owner identity from the browser instead of letting the API derive it from the session.
 */

"use client";

import { useState } from "react";
import { BookmarkIcon, TrashIcon } from "@/components/dashboard/Icons";
import type { DashboardSession } from "@/hooks/apiClient";
import { useCreateSavedSearch, useDeleteSavedSearch, useSavedSearches } from "@/hooks/useSavedSearches";
import type { PostingListQuery } from "@/lib/validation/postingSchemas";
import type { SavedSearchFilters } from "@/types/domain";

type Props = {
  session: DashboardSession;
  currentFilters: Partial<PostingListQuery>;
  onApply(filters: SavedSearchFilters): void;
};

function toSavedSearchFilters(filters: Partial<PostingListQuery>): SavedSearchFilters {
  return {
    q: filters.q,
    status: filters.status,
    companyId: filters.companyId,
    location: filters.location,
    employmentType: filters.employmentType
  };
}

export function SavedSearchesPanel({ session, currentFilters, onApply }: Props) {
  const [name, setName] = useState("Review focus");
  const searches = useSavedSearches(session);
  const createSearch = useCreateSavedSearch(session);
  const deleteSearch = useDeleteSavedSearch(session);

  function saveCurrentSearch() {
    createSearch.mutate({
      name,
      filters: toSavedSearchFilters(currentFilters)
    });
  }

  return (
    <section>
      <div className="mb-4">
        <h2 className="text-xl font-bold text-ink">Saved Searches</h2>
        <p className="text-sm text-slate-600">{searches.data?.savedSearches.length ?? 0} saved</p>
      </div>

      <div className="mb-3 flex gap-2">
        <input
          value={name}
          onChange={(event) => setName(event.target.value)}
          className="min-w-0 flex-1 rounded-md border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-forest focus:ring-2 focus:ring-forest/20"
          placeholder="Search name"
        />
        <button
          type="button"
          title="Save search"
          aria-label="Save current search"
          disabled={createSearch.isPending}
          onClick={saveCurrentSearch}
          className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-grape text-white disabled:opacity-50"
        >
          <BookmarkIcon className="h-5 w-5 fill-current" />
        </button>
      </div>

      <div className="grid gap-3">
        {searches.data?.savedSearches.map((search) => (
          <article key={search.id} className="rounded-lg border border-slate-200 bg-white p-4 shadow-panel">
            <div className="flex items-start justify-between gap-3">
              <button
                type="button"
                onClick={() => onApply(search.filters)}
                className="min-w-0 text-left text-sm font-bold text-ink hover:text-forest"
              >
                {search.name}
              </button>
              <button
                type="button"
                title="Delete"
                aria-label={`Delete ${search.name}`}
                disabled={deleteSearch.isPending}
                onClick={() => deleteSearch.mutate(search.id)}
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-slate-100 text-slate-700 hover:bg-rose-100 hover:text-rose-700 disabled:opacity-50"
              >
                <TrashIcon className="h-4 w-4 fill-current" />
              </button>
            </div>
            <p className="mt-2 text-xs text-slate-600">
              {Object.entries(search.filters)
                .map(([key, value]) => `${key}: ${value}`)
                .join(" - ") || "No filters"}
            </p>
          </article>
        ))}
      </div>

      {searches.isLoading ? <div className="rounded-md border border-slate-200 bg-white p-4 text-sm text-slate-600">Loading</div> : null}
      {searches.error ? <div className="rounded-md border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">{searches.error.message}</div> : null}
      {createSearch.error ? <div className="mt-3 rounded-md border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">{createSearch.error.message}</div> : null}
      {deleteSearch.error ? <div className="mt-3 rounded-md border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">{deleteSearch.error.message}</div> : null}
    </section>
  );
}
