/**
 * What this file does:
 * Defines domain-level TypeScript types that service, repository, route, and UI files share.
 *
 * What calls it:
 * Auth guards, validation schemas, services, repositories, and dashboard hooks import these types.
 *
 * What it calls:
 * This file intentionally calls nothing; it keeps the domain vocabulary dependency-free.
 *
 * Junior pitfall:
 * Duplicating string unions in many files until the API accepts one value and the service expects another.
 */

export const userRoles = ["ADMIN", "REVIEWER", "MODERATOR", "ANALYST"] as const;
export type UserRole = (typeof userRoles)[number];

export const jobPostingStatuses = [
  "DRAFT",
  "PENDING_REVIEW",
  "APPROVED",
  "REJECTED",
  "FLAGGED",
  "ARCHIVED"
] as const;
export type JobPostingStatus = (typeof jobPostingStatuses)[number];

export const employmentTypes = [
  "FULL_TIME",
  "PART_TIME",
  "CONTRACT",
  "TEMPORARY",
  "INTERNSHIP"
] as const;
export type EmploymentType = (typeof employmentTypes)[number];

export const moderationReasons = [
  "SPAM",
  "DISCRIMINATORY_LANGUAGE",
  "SCAM_RISK",
  "DUPLICATE",
  "OTHER"
] as const;
export type ModerationReason = (typeof moderationReasons)[number];

export const moderationCaseStatuses = ["OPEN", "IN_REVIEW", "RESOLVED", "DISMISSED"] as const;
export type ModerationCaseStatus = (typeof moderationCaseStatuses)[number];

export type PostingDecisionAction = "APPROVE" | "REJECT" | "FLAG";

export type Permission =
  | "posting.read"
  | "posting.create"
  | "posting.decide"
  | "moderation.read"
  | "moderation.resolve"
  | "savedSearch.readOwn"
  | "savedSearch.writeOwn"
  | "audit.read";

export type AuthSession = {
  userId: string;
  role: UserRole;
  email?: string;
};

export type CompanySummary = {
  id: string;
  name: string;
  riskScore: number;
};

export type PostingListItem = {
  id: string;
  title: string;
  location: string;
  employmentType: EmploymentType;
  status: JobPostingStatus;
  submittedAt: Date;
  reviewedAt: Date | null;
  decisionReason: string | null;
  company: CompanySummary;
  moderationCaseCount: number;
};

export type PostingDetail = PostingListItem & {
  description: string;
  salaryMin: number | null;
  salaryMax: number | null;
  submittedById: string;
  reviewedById: string | null;
};

export type ModerationCaseListItem = {
  id: string;
  postingId: string;
  postingTitle: string;
  companyName: string;
  reason: ModerationReason;
  status: ModerationCaseStatus;
  notes: string | null;
  createdAt: Date;
  assignedToId: string | null;
};

export type SavedSearchRecord = {
  id: string;
  ownerId: string;
  name: string;
  filters: SavedSearchFilters;
  createdAt: Date;
  updatedAt: Date;
};

export type SavedSearchFilters = {
  q?: string;
  status?: JobPostingStatus;
  companyId?: string;
  location?: string;
  employmentType?: EmploymentType;
  moderationStatus?: ModerationCaseStatus;
};

export type PaginatedResult<T> = {
  items: T[];
  page: number;
  pageSize: number;
  total: number;
};

// ⚠️ SENIOR NOTE: These types mirror Prisma enums but do not import Prisma, so service tests can run without a generated Prisma client.
export function isUserRole(value: string | null): value is UserRole {
  return userRoles.includes(value as UserRole);
}
