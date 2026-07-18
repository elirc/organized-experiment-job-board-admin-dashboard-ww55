/**
 * What this file does:
 * Owns Prisma reads and writes for job postings.
 *
 * What calls it:
 * `src/services/postingService.ts` calls this repository for posting list, create, detail, and status updates.
 *
 * What it calls:
 * `src/repositories/prisma.ts` and Prisma's `jobPosting` model.
 *
 * Junior pitfall:
 * Letting service files build Prisma `where` clauses directly, which spreads query behavior and data-leak risks.
 */

import type { Prisma } from "@prisma/client";
import type { CreatePostingInput, PostingListQuery } from "@/lib/validation/postingSchemas";
import type { DbClient } from "@/repositories/dbClient";
import { prisma } from "@/repositories/prisma";
import type { JobPostingStatus, PaginatedResult, PostingDetail, PostingListItem } from "@/types/domain";

type DecisionUpdate = {
  postingId: string;
  expectedCurrentStatus: JobPostingStatus;
  status: "APPROVED" | "REJECTED" | "FLAGGED";
  reviewedById: string;
  decisionReason?: string;
};

export type PostingRepository = {
  listPostings(filters: PostingListQuery): Promise<PaginatedResult<PostingListItem>>;
  findPostingById(postingId: string): Promise<PostingDetail | null>;
  createPosting(input: CreatePostingInput & { submittedById: string }): Promise<PostingDetail>;
  updatePostingDecision(input: DecisionUpdate): Promise<PostingDetail | null>;
};

function buildPostingWhere(filters: PostingListQuery): Prisma.JobPostingWhereInput {
  return {
    status: filters.status,
    companyId: filters.companyId,
    employmentType: filters.employmentType,
    location: filters.location ? { contains: filters.location, mode: "insensitive" } : undefined,
    OR: filters.q
      ? [
          { title: { contains: filters.q, mode: "insensitive" } },
          { description: { contains: filters.q, mode: "insensitive" } },
          { company: { name: { contains: filters.q, mode: "insensitive" } } }
        ]
      : undefined
  };
}

const postingInclude = {
  company: {
    select: {
      id: true,
      name: true,
      riskScore: true
    }
  },
  _count: {
    select: {
      moderationCases: true
    }
  }
} satisfies Prisma.JobPostingInclude;

type PostingWithCompany = Prisma.JobPostingGetPayload<{ include: typeof postingInclude }>;

function toListItem(posting: PostingWithCompany): PostingListItem {
  return {
    id: posting.id,
    title: posting.title,
    location: posting.location,
    employmentType: posting.employmentType,
    status: posting.status,
    submittedAt: posting.submittedAt,
    reviewedAt: posting.reviewedAt,
    decisionReason: posting.decisionReason,
    company: posting.company,
    moderationCaseCount: posting._count.moderationCases
  };
}

function toDetail(posting: PostingWithCompany): PostingDetail {
  return {
    ...toListItem(posting),
    description: posting.description,
    salaryMin: posting.salaryMin,
    salaryMax: posting.salaryMax,
    submittedById: posting.submittedById,
    reviewedById: posting.reviewedById
  };
}

export function createPostingRepository(client: DbClient = prisma): PostingRepository {
  return {
    async listPostings(filters) {
      const where = buildPostingWhere(filters);
      const skip = (filters.page - 1) * filters.pageSize;

      // ⚠️ SENIOR NOTE: `findMany` and `count` share the same `where`; drifting filters here would create confusing pagination and possible data exposure.
      const [rows, total] = await Promise.all([
        client.jobPosting.findMany({
          where,
          include: postingInclude,
          orderBy: [{ status: "asc" }, { submittedAt: "desc" }],
          skip,
          take: filters.pageSize
        }),
        client.jobPosting.count({ where })
      ]);

      return {
        items: rows.map(toListItem),
        page: filters.page,
        pageSize: filters.pageSize,
        total
      };
    },

    async findPostingById(postingId) {
      const posting = await client.jobPosting.findUnique({
        where: { id: postingId },
        include: postingInclude
      });

      return posting ? toDetail(posting) : null;
    },

    async createPosting(input) {
      const posting = await client.jobPosting.create({
        data: {
          companyId: input.companyId,
          title: input.title,
          location: input.location,
          employmentType: input.employmentType,
          description: input.description,
          salaryMin: input.salaryMin,
          salaryMax: input.salaryMax,
          status: "PENDING_REVIEW",
          submittedById: input.submittedById
        },
        include: postingInclude
      });

      return toDetail(posting);
    },

    async updatePostingDecision(input) {
      const result = await client.jobPosting.updateMany({
        where: {
          id: input.postingId,
          status: input.expectedCurrentStatus
        },
        data: {
          status: input.status,
          reviewedById: input.reviewedById,
          reviewedAt: new Date(),
          decisionReason: input.decisionReason
        }
      });

      if (result.count === 0) {
        return null;
      }

      const posting = await client.jobPosting.findUniqueOrThrow({
        where: { id: input.postingId },
        include: postingInclude
      });

      return toDetail(posting);
    }
  };
}
