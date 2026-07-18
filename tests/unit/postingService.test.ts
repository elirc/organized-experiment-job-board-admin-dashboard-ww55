import { describe, expect, it } from "vitest";
import { InvalidStateTransitionError } from "@/lib/http/errors";
import { decidePosting } from "@/services/postingService";
import type { AuthSession } from "@/types/domain";
import { approvedPosting, createFakeServiceDeps } from "./fakeServiceDeps";

const reviewerSession: AuthSession = {
  userId: "00000000-0000-0000-0000-000000000002",
  role: "REVIEWER"
};

describe("posting service transitions", () => {
  it("rejects approving a posting that is already approved", async () => {
    // This guards against duplicate write requests changing review history or generating misleading audit events.
    const deps = createFakeServiceDeps();
    deps.postingRepository.findPostingById = async () => approvedPosting;

    await expect(
      decidePosting(reviewerSession, approvedPosting.id, { action: "APPROVE", reason: "Approved again." }, deps)
    ).rejects.toBeInstanceOf(InvalidStateTransitionError);

    expect(deps.postingRepository.updatePostingDecision).not.toHaveBeenCalled();
    expect(deps.auditLogRepository.createAuditLog).not.toHaveBeenCalled();
  });
});
