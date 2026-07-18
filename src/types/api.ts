import type { DashboardSession } from "@/hooks/apiClient";
import type { ModerationCaseListItem, PaginatedResult, PostingListItem, SavedSearchRecord, UserRole } from "@/types/domain";

export type SerializedPostingListItem = Omit<PostingListItem, "submittedAt" | "reviewedAt"> & {
  submittedAt: string;
  reviewedAt: string | null;
};

export type SerializedModerationCaseListItem = Omit<ModerationCaseListItem, "createdAt"> & {
  createdAt: string;
};

export type SerializedSavedSearchRecord = Omit<SavedSearchRecord, "createdAt" | "updatedAt"> & {
  createdAt: string;
  updatedAt: string;
};

export type PostingListResponse = PaginatedResult<SerializedPostingListItem>;
export type ModerationListResponse = PaginatedResult<SerializedModerationCaseListItem>;

export type SessionResponse = {
  session: DashboardSession | null;
  availableRoles: UserRole[];
};
