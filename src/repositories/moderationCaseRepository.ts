/**
 * What this file does:
 * Owns Prisma reads and writes for moderation cases.
 *
 * What calls it:
 * `src/services/moderationService.ts` and `src/services/postingService.ts`.
 *
 * What it calls:
 * `src/repositories/prisma.ts` and Prisma's `moderationCase` model.
 *
 * Junior pitfall:
 * Updating a moderation case without also thinking about the posting workflow that created it.
 */

import type { ModerationCaseStatus, Prisma } from "@prisma/client";
import { prisma } from "@/repositories/prisma";
import type { DbClient } from "@/repositories/dbClient";
import type { ModerationListQuery } from "@/lib/validation/moderationSchemas";
import type { ModerationCaseListItem, ModerationReason, PaginatedResult } from "@/types/domain";

export type ModerationCaseRecord = ModerationCaseListItem & {
  resolutionNotes: string | null;
  resolvedById: string | null;
  resolvedAt: Date | null;
};

export type ModerationCaseRepository = {
  listCases(filters: ModerationListQuery): Promise<PaginatedResult<ModerationCaseListItem>>;
  findCaseById(caseId: string): Promise<ModerationCaseRecord | null>;
  createCase(input: { postingId: string; openedById: string; reason: ModerationReason; notes?: string }): Promise<ModerationCaseRecord>;
  resolveCase(input: { caseId: string; status: Extract<ModerationCaseStatus, "RESOLVED" | "DISMISSED">; resolutionNotes: string; resolvedById: string }): Promise<ModerationCaseRecord>;
};

const moderationInclude = {
  posting: {
    select: {
      id: true,
      title: true,
      company: {
        select: {
          name: true
        }
      }
    }
  }
} satisfies Prisma.ModerationCaseInclude;

type ModerationCaseWithPosting = Prisma.ModerationCaseGetPayload<{ include: typeof moderationInclude }>;

function toRecord(row: ModerationCaseWithPosting): ModerationCaseRecord {
  return {
    id: row.id,
    postingId: row.postingId,
    postingTitle: row.posting.title,
    companyName: row.posting.company.name,
    reason: row.reason,
    status: row.status,
    notes: row.notes,
    createdAt: row.createdAt,
    assignedToId: row.assignedToId,
    resolutionNotes: row.resolutionNotes,
    resolvedById: row.resolvedById,
    resolvedAt: row.resolvedAt
  };
}

function buildModerationWhere(filters: ModerationListQuery): Prisma.ModerationCaseWhereInput {
  return {
    status: filters.status,
    reason: filters.reason,
    assignedToId: filters.assignedToId
  };
}

export function createModerationCaseRepository(client: DbClient = prisma): ModerationCaseRepository {
  return {
    async listCases(filters) {
      const where = buildModerationWhere(filters);
      const skip = (filters.page - 1) * filters.pageSize;

      // ⚠️ SENIOR NOTE: The include grabs posting and company in one query shape to avoid a subtle N+1 loop in moderation dashboards.
      const [rows, total] = await Promise.all([
        client.moderationCase.findMany({
          where,
          include: moderationInclude,
          orderBy: [{ status: "asc" }, { createdAt: "desc" }],
          skip,
          take: filters.pageSize
        }),
        client.moderationCase.count({ where })
      ]);

      return {
        items: rows.map(toRecord),
        page: filters.page,
        pageSize: filters.pageSize,
        total
      };
    },

    async findCaseById(caseId) {
      const row = await client.moderationCase.findUnique({
        where: { id: caseId },
        include: moderationInclude
      });

      return row ? toRecord(row) : null;
    },

    async createCase(input) {
      const row = await client.moderationCase.create({
        data: {
          postingId: input.postingId,
          openedById: input.openedById,
          reason: input.reason,
          notes: input.notes,
          status: "OPEN"
        },
        include: moderationInclude
      });

      return toRecord(row);
    },

    async resolveCase(input) {
      const row = await client.moderationCase.update({
        where: { id: input.caseId },
        data: {
          status: input.status,
          resolutionNotes: input.resolutionNotes,
          resolvedById: input.resolvedById,
          resolvedAt: new Date()
        },
        include: moderationInclude
      });

      return toRecord(row);
    }
  };
}
