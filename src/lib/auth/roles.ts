/**
 * What this file does:
 * Defines role-based permissions and exposes small guards used by API routes and services.
 *
 * What calls it:
 * `src/lib/auth/session.ts`, route handlers, and service functions call `requirePermission()`.
 *
 * What it calls:
 * `src/lib/http/errors.ts` to reject unauthorized actions with a stable 403 response.
 *
 * Junior pitfall:
 * Checking `session.role === "ADMIN"` inline everywhere, which hides product rules inside unrelated files.
 */

import { ForbiddenError } from "@/lib/http/errors";
import type { AuthSession, Permission, UserRole } from "@/types/domain";

export const rolePermissions: Record<UserRole, Permission[]> = {
  ADMIN: [
    "posting.read",
    "posting.create",
    "posting.decide",
    "moderation.read",
    "moderation.resolve",
    "savedSearch.readOwn",
    "savedSearch.writeOwn",
    "audit.read"
  ],
  REVIEWER: ["posting.read", "posting.create", "posting.decide", "moderation.read", "savedSearch.readOwn", "savedSearch.writeOwn"],
  MODERATOR: ["posting.read", "moderation.read", "moderation.resolve", "savedSearch.readOwn", "savedSearch.writeOwn"],
  ANALYST: ["posting.read", "moderation.read", "savedSearch.readOwn", "savedSearch.writeOwn"]
};

export function hasPermission(role: UserRole, permission: Permission): boolean {
  return rolePermissions[role].includes(permission);
}

export function requirePermission(session: AuthSession, permission: Permission): void {
  // ⚠️ SENIOR NOTE: Centralizing permission checks makes future role changes reviewable in one file instead of requiring a global hunt.
  if (!hasPermission(session.role, permission)) {
    throw new ForbiddenError(`Role ${session.role} cannot perform ${permission}`);
  }
}
