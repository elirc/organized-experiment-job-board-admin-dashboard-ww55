/**
 * What this file does:
 * Defines the demo admin identities that can sign into the dashboard locally.
 *
 * What calls it:
 * `src/app/api/session/route.ts` uses these records to mint trusted session cookies, and
 * `src/components/dashboard/AdminDashboard.tsx` reads the same role list to render the sign-in switcher.
 *
 * What it calls:
 * `src/types/domain.ts` for the canonical `UserRole` union.
 *
 * Junior pitfall:
 * Duplicating seeded user ids in unrelated files until auth, seed data, and UI drift out of sync.
 */

import type { AuthSession, UserRole } from "@/types/domain";

export const demoAdminSessions: Record<UserRole, AuthSession> = {
  ADMIN: {
    userId: "00000000-0000-0000-0000-000000000001",
    role: "ADMIN",
    email: "admin@example.com"
  },
  REVIEWER: {
    userId: "00000000-0000-0000-0000-000000000002",
    role: "REVIEWER",
    email: "reviewer@example.com"
  },
  MODERATOR: {
    userId: "00000000-0000-0000-0000-000000000003",
    role: "MODERATOR",
    email: "moderator@example.com"
  },
  ANALYST: {
    userId: "00000000-0000-0000-0000-000000000004",
    role: "ANALYST",
    email: "analyst@example.com"
  }
};

export const demoRoleOptions = Object.keys(demoAdminSessions) as UserRole[];

// ⚠️ SENIOR NOTE: The ids here intentionally match `prisma/seed.ts` so the demo session cookie always points at real seeded users.
export function getDemoSessionForRole(role: UserRole): AuthSession {
  return demoAdminSessions[role];
}
