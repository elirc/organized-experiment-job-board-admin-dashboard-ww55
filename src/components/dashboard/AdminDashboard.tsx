/**
 * What this file does:
 * Composes the admin dashboard shell, trusted session switcher, queue filters, moderation panel, and saved searches.
 *
 * What calls it:
 * `src/app/page.tsx` renders this as the first screen.
 *
 * What it calls:
 * Dashboard panels and React Query hooks through child components.
 *
 * Junior pitfall:
 * Fetching backend data directly here until the top-level component becomes a mix of layout, API calls, and business decisions.
 */

"use client";

import { useState } from "react";
import { demoRoleOptions } from "@/lib/auth/demoUsers";
import { ModerationPanel } from "@/components/dashboard/ModerationPanel";
import { PostingQueue } from "@/components/dashboard/PostingQueue";
import { SavedSearchesPanel } from "@/components/dashboard/SavedSearchesPanel";
import { useAdminSession, useClearAdminSession, useSetAdminSession } from "@/hooks/useAdminSession";
import type { PostingListQuery } from "@/lib/validation/postingSchemas";
import type { SavedSearchFilters } from "@/types/domain";

export function AdminDashboard() {
  const [filters, setFilters] = useState<Partial<PostingListQuery>>({
    status: "PENDING_REVIEW",
    page: 1,
    pageSize: 20
  });
  const sessionQuery = useAdminSession();
  const setSession = useSetAdminSession();
  const clearSession = useClearAdminSession();
  const session = sessionQuery.data?.session ?? null;

  function applySavedSearch(savedFilters: SavedSearchFilters) {
    // ⚠️ SENIOR NOTE: Saved searches restore only allowed filter keys; pagination stays controlled by the current view.
    setFilters({ ...savedFilters, page: 1, pageSize: 20 });
  }

  return (
    <main className="min-h-screen bg-mist">
      <section className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl flex-col gap-6 px-5 py-6 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <p className="text-sm font-semibold uppercase tracking-wide text-forest">Operations</p>
            <h1 className="mt-2 text-3xl font-bold text-ink">Job Board Admin</h1>
            <p className="mt-2 text-sm text-slate-600">
              {session ? `${session.email ?? session.userId} signed in as ${session.role}` : "Choose a demo operator to open the dashboard."}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2" aria-label="Role">
            {demoRoleOptions.map((option) => (
              <button
                key={option}
                type="button"
                onClick={() => setSession.mutate(option)}
                disabled={setSession.isPending}
                className={`rounded-md border px-3 py-2 text-sm font-semibold transition ${
                  session?.role === option
                    ? "border-ink bg-ink text-white"
                    : "border-slate-300 bg-white text-ink hover:border-forest hover:text-forest"
                } disabled:opacity-60`}
              >
                {option}
              </button>
            ))}
            <button
              type="button"
              onClick={() => clearSession.mutate()}
              disabled={!session || clearSession.isPending}
              className="rounded-md border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-700 disabled:opacity-50"
            >
              Sign out
            </button>
          </div>
        </div>
      </section>

      {sessionQuery.isLoading ? (
        <div className="mx-auto max-w-7xl px-5 py-6">
          <div className="rounded-lg border border-slate-200 bg-white p-6 shadow-panel">Loading dashboard session</div>
        </div>
      ) : null}

      {!sessionQuery.isLoading && !session ? (
        <div className="mx-auto max-w-7xl px-5 py-6">
          <section className="rounded-lg border border-slate-200 bg-white p-6 shadow-panel">
            <h2 className="text-xl font-bold text-ink">Sign In</h2>
            <p className="mt-2 text-sm text-slate-600">
              This demo uses a signed HttpOnly cookie. Pick a role above to issue a trusted session, then the dashboard will query the API using that cookie.
            </p>
          </section>
        </div>
      ) : null}

      {session ? (
        <div className="mx-auto grid max-w-7xl gap-6 px-5 py-6 lg:grid-cols-[minmax(0,1fr)_390px]">
          <PostingQueue session={session} filters={filters} onFiltersChange={setFilters} />
          <div className="grid content-start gap-6">
            <ModerationPanel session={session} />
            <SavedSearchesPanel session={session} currentFilters={filters} onApply={applySavedSearch} />
          </div>
        </div>
      ) : null}
    </main>
  );
}
