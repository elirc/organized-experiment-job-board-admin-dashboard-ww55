/**
 * What this file does:
 * Records audit events for sensitive admin actions.
 *
 * What calls it:
 * `src/services/postingService.ts`, `src/services/moderationService.ts`, and `src/services/savedSearchService.ts`.
 *
 * What it calls:
 * `src/repositories/prisma.ts` and Prisma's `auditLog` model.
 *
 * Junior pitfall:
 * Treating audit logs as UI decoration instead of a security and operations trail.
 */

import type { Prisma } from "@prisma/client";
import { prisma } from "@/repositories/prisma";
import type { DbClient } from "@/repositories/dbClient";

export type AuditAction =
  | "POSTING_CREATED"
  | "POSTING_APPROVED"
  | "POSTING_REJECTED"
  | "POSTING_FLAGGED"
  | "MODERATION_CASE_RESOLVED"
  | "MODERATION_CASE_DISMISSED"
  | "SAVED_SEARCH_CREATED"
  | "SAVED_SEARCH_UPDATED"
  | "SAVED_SEARCH_DELETED";

export type AuditLogRepository = {
  createAuditLog(input: {
    actorId: string;
    action: AuditAction;
    entityType: "JobPosting" | "ModerationCase" | "SavedSearch";
    entityId: string;
    metadata?: Prisma.InputJsonValue;
  }): Promise<void>;
};

export function createAuditLogRepository(client: DbClient = prisma): AuditLogRepository {
  return {
    async createAuditLog(input) {
      // ⚠️ SENIOR NOTE: Audit writes should be fire-and-observe, not fire-and-forget; callers await this so failures are visible during protected actions.
      await client.auditLog.create({
        data: {
          actorId: input.actorId,
          action: input.action,
          entityType: input.entityType,
          entityId: input.entityId,
          metadata: input.metadata
        }
      });
    }
  };
}
