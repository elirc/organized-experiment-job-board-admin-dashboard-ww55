import { vi } from "vitest";
import type { ServiceDeps } from "@/services/serviceDeps";
import type { PostingDetail } from "@/types/domain";

export const approvedPosting: PostingDetail = {
  id: "20000000-0000-0000-0000-000000000010",
  title: "Approved Backend Engineer",
  location: "Remote",
  employmentType: "FULL_TIME",
  status: "APPROVED",
  submittedAt: new Date("2026-04-01T12:00:00Z"),
  reviewedAt: new Date("2026-04-02T12:00:00Z"),
  decisionReason: "Already approved",
  company: {
    id: "10000000-0000-0000-0000-000000000010",
    name: "Test Company",
    riskScore: 4
  },
  moderationCaseCount: 0,
  description: "A long enough job description for service-level tests that never touches the database.",
  salaryMin: 120000,
  salaryMax: 150000,
  submittedById: "00000000-0000-0000-0000-000000000002",
  reviewedById: "00000000-0000-0000-0000-000000000001"
};

export function createFakeServiceDeps(overrides: Partial<ServiceDeps> = {}): ServiceDeps {
  const deps = {
    postingRepository: {
      listPostings: vi.fn(),
      findPostingById: vi.fn(),
      createPosting: vi.fn(),
      updatePostingDecision: vi.fn()
    },
    moderationCaseRepository: {
      listCases: vi.fn(),
      findCaseById: vi.fn(),
      createCase: vi.fn(),
      resolveCase: vi.fn()
    },
    savedSearchRepository: {
      listForOwner: vi.fn(),
      findOwnedById: vi.fn(),
      createForOwner: vi.fn(),
      updateOwned: vi.fn(),
      deleteOwned: vi.fn()
    },
    auditLogRepository: {
      createAuditLog: vi.fn()
    },
    runInTransaction: vi.fn()
  } as unknown as ServiceDeps;

  deps.runInTransaction = vi.fn(async (callback) => callback(deps));

  return {
    ...deps,
    ...overrides
  };
}
