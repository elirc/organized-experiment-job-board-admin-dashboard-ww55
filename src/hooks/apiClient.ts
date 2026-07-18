/**
 * What this file does:
 * Provides a small typed fetch wrapper for dashboard React Query hooks.
 *
 * What calls it:
 * `src/hooks/usePostings.ts`, `src/hooks/useModerationCases.ts`, and `src/hooks/useSavedSearches.ts`.
 *
 * What it calls:
 * Browser `fetch()` against same-origin REST endpoints that read a trusted session cookie server-side.
 *
 * Junior pitfall:
 * Silently ignoring non-2xx responses and making mutations look successful when the backend rejected them.
 */

import type { UserRole } from "@/types/domain";

export type DashboardSession = {
  userId: string;
  role: UserRole;
  email?: string;
};

type ApiErrorBody = {
  error?: {
    code: string;
    message: string;
  };
};

export class ApiClientError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly code = "UNKNOWN"
  ) {
    super(message);
  }
}

export async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const response = await fetch(path, {
    ...init,
    credentials: "same-origin",
    headers: {
      ...(init.body ? { "content-type": "application/json" } : {}),
      ...init.headers
    }
  });

  if (!response.ok) {
    const body = (await response.json().catch(() => ({}))) as ApiErrorBody;
    // ⚠️ SENIOR NOTE: React Query needs rejected promises for error states; returning error JSON here would make broken writes appear successful.
    throw new ApiClientError(body.error?.message ?? "Request failed", response.status, body.error?.code);
  }

  return (await response.json()) as T;
}
