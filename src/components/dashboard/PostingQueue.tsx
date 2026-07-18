/**
 * What this file does:
 * Renders posting queue filters and review actions.
 *
 * What calls it:
 * `src/components/dashboard/AdminDashboard.tsx`.
 *
 * What it calls:
 * `src/hooks/usePostings.ts` for list data and posting decisions.
 *
 * Junior pitfall:
 * Hiding approval rules in button handlers instead of sending explicit commands to the backend service.
 */

"use client";

import { CheckIcon, FlagIcon, XIcon } from "@/components/dashboard/Icons";
import type { DashboardSession } from "@/hooks/apiClient";
import { usePostingDecision, usePostings } from "@/hooks/usePostings";
import type { PostingListQuery } from "@/lib/validation/postingSchemas";
import type { JobPostingStatus } from "@/types/domain";

const statusTabs: Array<JobPostingStatus | "ALL"> = ["ALL", "PENDING_REVIEW", "FLAGGED", "APPROVED", "REJECTED"];

type Props = {
  session: DashboardSession;
  filters: Partial<PostingListQuery>;
  onFiltersChange(filters: Partial<PostingListQuery>): void;
};

function formatDate(value: string) {
  return new Intl.DateTimeFormat("en", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }).format(
    new Date(value)
  );
}

function statusClasses(status: JobPostingStatus) {
  const classes: Record<JobPostingStatus, string> = {
    DRAFT: "bg-slate-100 text-slate-700",
    PENDING_REVIEW: "bg-amber-100 text-amber-800",
    APPROVED: "bg-emerald-100 text-forest",
    REJECTED: "bg-rose-100 text-rose-700",
    FLAGGED: "bg-orange-100 text-coral",
    ARCHIVED: "bg-slate-200 text-slate-700"
  };

  return classes[status];
}

export function PostingQueue({ session, filters, onFiltersChange }: Props) {
  const postings = usePostings(session, filters);
  const decision = usePostingDecision();

  return (
    <section className="min-w-0">
      <div className="mb-4 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div>
          <h2 className="text-xl font-bold text-ink">Posting Queue</h2>
          <p className="text-sm text-slate-600">{postings.data?.total ?? 0} postings</p>
        </div>

        <label className="relative block md:w-72">
          <span className="sr-only">Search</span>
          <input
            value={filters.q ?? ""}
            onChange={(event) => onFiltersChange({ ...filters, q: event.target.value || undefined, page: 1 })}
            placeholder="Search title, company, text"
            className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-forest focus:ring-2 focus:ring-forest/20"
          />
        </label>
      </div>

      <div className="mb-4 flex flex-wrap gap-2">
        {statusTabs.map((status) => {
          const selected = status === "ALL" ? !filters.status : filters.status === status;
          return (
            <button
              key={status}
              type="button"
              onClick={() => onFiltersChange({ ...filters, status: status === "ALL" ? undefined : status, page: 1 })}
              className={`rounded-md border px-3 py-2 text-sm font-semibold ${
                selected ? "border-forest bg-forest text-white" : "border-slate-300 bg-white text-slate-700 hover:border-forest"
              }`}
            >
              {status.replace("_", " ")}
            </button>
          );
        })}
      </div>

      {postings.isLoading ? <div className="rounded-md border border-slate-200 bg-white p-5 text-sm text-slate-600">Loading</div> : null}
      {postings.error ? <div className="rounded-md border border-rose-200 bg-rose-50 p-5 text-sm text-rose-700">{postings.error.message}</div> : null}

      <div className="grid gap-3">
        {postings.data?.items.map((posting) => (
          <article key={posting.id} className="rounded-lg border border-slate-200 bg-white p-5 shadow-panel">
            <div className="flex flex-col gap-4 xl:flex-row xl:items-start xl:justify-between">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-base font-bold text-ink">{posting.title}</h3>
                  <span className={`rounded px-2 py-1 text-xs font-bold ${statusClasses(posting.status)}`}>{posting.status.replace("_", " ")}</span>
                </div>
                <p className="mt-1 text-sm text-slate-600">
                  {posting.company.name} - {posting.location} - {posting.employmentType.replace("_", " ")}
                </p>
                <p className="mt-2 text-xs font-medium text-slate-500">
                  Submitted {formatDate(posting.submittedAt)} - Risk {posting.company.riskScore} - Cases {posting.moderationCaseCount}
                </p>
              </div>

              <div className="flex shrink-0 gap-2">
                <button
                  type="button"
                  title="Approve"
                  aria-label={`Approve ${posting.title}`}
                  disabled={decision.isPending}
                  onClick={() => decision.mutate({ postingId: posting.id, input: { action: "APPROVE", reason: "Approved from admin review queue." } })}
                  className="inline-flex h-10 w-10 items-center justify-center rounded-md bg-forest text-white disabled:opacity-50"
                >
                  <CheckIcon className="h-5 w-5 fill-current" />
                </button>
                <button
                  type="button"
                  title="Reject"
                  aria-label={`Reject ${posting.title}`}
                  disabled={decision.isPending}
                  onClick={() =>
                    decision.mutate({
                      postingId: posting.id,
                      input: { action: "REJECT", reason: "Rejected because required posting details need correction." }
                    })
                  }
                  className="inline-flex h-10 w-10 items-center justify-center rounded-md bg-coral text-white disabled:opacity-50"
                >
                  <XIcon className="h-5 w-5 fill-current" />
                </button>
                <button
                  type="button"
                  title="Flag"
                  aria-label={`Flag ${posting.title}`}
                  disabled={decision.isPending}
                  onClick={() =>
                    decision.mutate({
                      postingId: posting.id,
                      input: {
                        action: "FLAG",
                        moderationReason: "SCAM_RISK",
                        notes: "Flagged from review because this posting needs moderator investigation."
                      }
                    })
                  }
                  className="inline-flex h-10 w-10 items-center justify-center rounded-md bg-amber text-white disabled:opacity-50"
                >
                  <FlagIcon className="h-5 w-5 fill-current" />
                </button>
              </div>
            </div>
          </article>
        ))}
      </div>

      {decision.error ? <div className="mt-3 rounded-md border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">{decision.error.message}</div> : null}
    </section>
  );
}
