/**
 * What this file does:
 * Owns saved-search CRUD rules, including owner-based data isolation.
 *
 * What calls it:
 * Saved-search API routes under `src/app/api/saved-searches/.../route.ts`.
 *
 * What it calls:
 * Auth permission guards, saved-search repository methods, and audit logging through `ServiceDeps`.
 *
 * Junior pitfall:
 * Trusting an `ownerId` from the request body instead of using the authenticated session user.
 */

import { requirePermission } from "@/lib/auth/roles";
import { NotFoundError } from "@/lib/http/errors";
import type { CreateSavedSearchInput, UpdateSavedSearchInput } from "@/lib/validation/savedSearchSchemas";
import { defaultServiceDeps, type ServiceDeps } from "@/services/serviceDeps";
import type { AuthSession, SavedSearchRecord } from "@/types/domain";

export async function listSavedSearches(
  session: AuthSession,
  deps: ServiceDeps = defaultServiceDeps
): Promise<SavedSearchRecord[]> {
  requirePermission(session, "savedSearch.readOwn");

  // ⚠️ SENIOR NOTE: The session user id, not a client-provided owner id, is the isolation key for private saved searches.
  return deps.savedSearchRepository.listForOwner(session.userId);
}

export async function createSavedSearch(
  session: AuthSession,
  input: CreateSavedSearchInput,
  deps: ServiceDeps = defaultServiceDeps
): Promise<SavedSearchRecord> {
  requirePermission(session, "savedSearch.writeOwn");

  return deps.runInTransaction(async (repositories) => {
    const savedSearch = await repositories.savedSearchRepository.createForOwner(session.userId, input);

    await repositories.auditLogRepository.createAuditLog({
      actorId: session.userId,
      action: "SAVED_SEARCH_CREATED",
      entityType: "SavedSearch",
      entityId: savedSearch.id,
      metadata: { name: savedSearch.name }
    });

    return savedSearch;
  });
}

export async function updateSavedSearch(
  session: AuthSession,
  searchId: string,
  input: UpdateSavedSearchInput,
  deps: ServiceDeps = defaultServiceDeps
): Promise<SavedSearchRecord> {
  requirePermission(session, "savedSearch.writeOwn");

  return deps.runInTransaction(async (repositories) => {
    const savedSearch = await repositories.savedSearchRepository.updateOwned(searchId, session.userId, input);
    if (!savedSearch) {
      throw new NotFoundError("Saved search not found");
    }

    await repositories.auditLogRepository.createAuditLog({
      actorId: session.userId,
      action: "SAVED_SEARCH_UPDATED",
      entityType: "SavedSearch",
      entityId: savedSearch.id,
      metadata: { name: savedSearch.name }
    });

    return savedSearch;
  });
}

export async function deleteSavedSearch(
  session: AuthSession,
  searchId: string,
  deps: ServiceDeps = defaultServiceDeps
): Promise<void> {
  requirePermission(session, "savedSearch.writeOwn");

  await deps.runInTransaction(async (repositories) => {
    const deleted = await repositories.savedSearchRepository.deleteOwned(searchId, session.userId);
    if (!deleted) {
      throw new NotFoundError("Saved search not found");
    }

    await repositories.auditLogRepository.createAuditLog({
      actorId: session.userId,
      action: "SAVED_SEARCH_DELETED",
      entityType: "SavedSearch",
      entityId: searchId
    });
  });
}
