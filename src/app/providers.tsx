/**
 * What this file does:
 * Provides React Query to client components in the App Router tree.
 *
 * What calls it:
 * `src/app/layout.tsx` wraps the application with this provider.
 *
 * What it calls:
 * `@tanstack/react-query` to create and share a browser-side query cache.
 *
 * Junior pitfall:
 * Creating a new QueryClient on every render, which drops cache state and causes duplicate requests.
 */

"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useState, type ReactNode } from "react";

export function Providers({ children }: { children: ReactNode }) {
  // ⚠️ SENIOR NOTE: `useState` creates the client once per browser session instead of once per render.
  const [queryClient] = useState(() => new QueryClient());

  return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
}
