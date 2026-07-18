/**
 * What this file does:
 * Renders open moderation cases and terminal resolution actions.
 *
 * What calls it:
 * `src/components/dashboard/AdminDashboard.tsx`.
 *
 * What it calls:
 * `src/hooks/useModerationCases.ts` for case reads and resolution writes.
 *
 * Junior pitfall:
 * Assuming a visible button is authorization; the backend still performs the decisive role check.
 */

"use client";

import { CheckIcon, XIcon } from "@/components/dashboard/Icons";
import type { DashboardSession } from "@/hooks/apiClient";
import { useModerationCases, useResolveModerationCase } from "@/hooks/useModerationCases";

type Props = {
  session: DashboardSession;
};

export function ModerationPanel({ session }: Props) {
  const cases = useModerationCases(session, "OPEN");
  const resolveCase = useResolveModerationCase();

  return (
    <section>
      <div className="mb-4">
        <h2 className="text-xl font-bold text-ink">Moderation</h2>
        <p className="text-sm text-slate-600">{cases.data?.total ?? 0} open cases</p>
      </div>

      <div className="grid gap-3">
        {cases.data?.items.map((item) => (
          <article key={item.id} className="rounded-lg border border-slate-200 bg-white p-4 shadow-panel">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-sm font-bold text-ink">{item.postingTitle}</p>
                <p className="mt-1 text-xs text-slate-600">
                  {item.companyName} - {item.reason.replace("_", " ")}
                </p>
              </div>
              <span className="rounded bg-orange-100 px-2 py-1 text-xs font-bold text-coral">{item.status}</span>
            </div>
            {item.notes ? <p className="mt-3 text-sm text-slate-700">{item.notes}</p> : null}
            <div className="mt-4 flex gap-2">
              <button
                type="button"
                title="Resolve"
                aria-label={`Resolve moderation case for ${item.postingTitle}`}
                disabled={resolveCase.isPending}
                onClick={() =>
                  resolveCase.mutate({
                    caseId: item.id,
                    input: { status: "RESOLVED", resolutionNotes: "Resolved after moderator confirmed the posting violates policy." }
                  })
                }
                className="inline-flex h-9 w-9 items-center justify-center rounded-md bg-forest text-white disabled:opacity-50"
              >
                <CheckIcon className="h-5 w-5 fill-current" />
              </button>
              <button
                type="button"
                title="Dismiss"
                aria-label={`Dismiss moderation case for ${item.postingTitle}`}
                disabled={resolveCase.isPending}
                onClick={() =>
                  resolveCase.mutate({
                    caseId: item.id,
                    input: { status: "DISMISSED", resolutionNotes: "Dismissed after moderator found no policy violation." }
                  })
                }
                className="inline-flex h-9 w-9 items-center justify-center rounded-md bg-slate-700 text-white disabled:opacity-50"
              >
                <XIcon className="h-5 w-5 fill-current" />
              </button>
            </div>
          </article>
        ))}
      </div>

      {cases.isLoading ? <div className="rounded-md border border-slate-200 bg-white p-4 text-sm text-slate-600">Loading</div> : null}
      {cases.error ? <div className="rounded-md border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">{cases.error.message}</div> : null}
      {resolveCase.error ? <div className="mt-3 rounded-md border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">{resolveCase.error.message}</div> : null}
    </section>
  );
}
