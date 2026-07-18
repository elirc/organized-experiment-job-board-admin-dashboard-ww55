/**
 * What this file does:
 * Owns job posting business rules, including review queue access and status transitions.
 *
 * What calls it:
 * Posting API routes under `src/app/api/postings/.../route.ts`.
 *
 * What it calls:
 * Auth permission guards, posting validation types, and posting, moderation, and audit repositories through `ServiceDeps`.
 *
 * Junior pitfall:
 * Updating `status` directly from a route handler without checking the current state or writing an audit log.
 */

import { requirePermission } from "@/lib/auth/roles";
import { InvalidStateTransitionError, NotFoundError } from "@/lib/http/errors";
import type { CreatePostingInput, PostingDecisionInput, PostingListQuery } from "@/lib/validation/postingSchemas";
import type { AuditAction } from "@/repositories/auditLogRepository";
import type { ModerationCaseRecord } from "@/repositories/moderationCaseRepository";
import { defaultServiceDeps, type ServiceDeps } from "@/services/serviceDeps";
import type { AuthSession, JobPostingStatus, PostingDetail, PostingListItem, PaginatedResult, PostingDecisionAction } from "@/types/domain";

export type PostingDecisionResult = {
  posting: PostingDetail;
  moderationCase?: ModerationCaseRecord;
};

const allowedDecisionActionsByStatus: Record<JobPostingStatus, PostingDecisionAction[]> = {
  DRAFT: [],
  PENDING_REVIEW: ["APPROVE", "REJECT", "FLAG"],
  APPROVED: [],
  REJECTED: [],
  FLAGGED: ["APPROVE", "REJECT"],
  ARCHIVED: []
};

export function assertPostingDecisionAllowed(currentStatus: JobPostingStatus, action: PostingDecisionAction): void {
  // ⚠️ SENIOR NOTE: State-transition guards belong before writes; otherwise repeated approval or rejection requests silently corrupt review history.
  if (!allowedDecisionActionsByStatus[currentStatus].includes(action)) {
    throw new InvalidStateTransitionError(`Cannot ${action.toLowerCase()} a posting while it is ${currentStatus}`);
  }
}

function auditActionForDecision(action: PostingDecisionInput["action"]): AuditAction {
  if (action === "APPROVE") {
    return "POSTING_APPROVED";
  }

  if (action === "REJECT") {
    return "POSTING_REJECTED";
  }

  return "POSTING_FLAGGED";
}

export async function listPostingQueue(
  session: AuthSession,
  filters: PostingListQuery,
  deps: ServiceDeps = defaultServiceDeps
): Promise<PaginatedResult<PostingListItem>> {
  requirePermission(session, "posting.read");
  return deps.postingRepository.listPostings(filters);
}

export async function createPosting(
  session: AuthSession,
  input: CreatePostingInput,
  deps: ServiceDeps = defaultServiceDeps
): Promise<PostingDetail> {
  requirePermission(session, "posting.create");

  return deps.runInTransaction(async (repositories) => {
    const posting = await repositories.postingRepository.createPosting({
      ...input,
      submittedById: session.userId
    });

    await repositories.auditLogRepository.createAuditLog({
      actorId: session.userId,
      action: "POSTING_CREATED",
      entityType: "JobPosting",
      entityId: posting.id,
      metadata: { status: posting.status }
    });

    return posting;
  });
}

export async function decidePosting(
  session: AuthSession,
  postingId: string,
  input: PostingDecisionInput,
  deps: ServiceDeps = defaultServiceDeps
): Promise<PostingDecisionResult> {
  requirePermission(session, "posting.decide");

  return deps.runInTransaction(async (repositories) => {
    const currentPosting = await repositories.postingRepository.findPostingById(postingId);
    if (!currentPosting) {
      throw new NotFoundError("Posting not found");
    }

    assertPostingDecisionAllowed(currentPosting.status, input.action);

    const nextStatus = input.action === "APPROVE" ? "APPROVED" : input.action === "REJECT" ? "REJECTED" : "FLAGGED";
    const decisionReason = input.action === "FLAG" ? input.notes : input.reason;

    const posting = await repositories.postingRepository.updatePostingDecision({
      postingId,
      expectedCurrentStatus: currentPosting.status,
      status: nextStatus,
      reviewedById: session.userId,
      decisionReason
    });

    // ⚠️ SENIOR NOTE: The conditional update turns stale reviewer reads into explicit conflicts instead of last-write-wins data loss.
    if (!posting) {
      throw new InvalidStateTransitionError(
        `Posting ${postingId} changed after review began. Refresh the queue and retry the decision.`
      );
    }

    const moderationCase =
      input.action === "FLAG"
        ? await repositories.moderationCaseRepository.createCase({
            postingId,
            openedById: session.userId,
            reason: input.moderationReason,
            notes: input.notes
          })
        : undefined;

    await repositories.auditLogRepository.createAuditLog({
      actorId: session.userId,
      action: auditActionForDecision(input.action),
      entityType: "JobPosting",
      entityId: posting.id,
      metadata: {
        fromStatus: currentPosting.status,
        toStatus: posting.status,
        moderationCaseId: moderationCase?.id
      }
    });

    return { posting, moderationCase };
  });
}
