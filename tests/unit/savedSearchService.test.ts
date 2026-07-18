import { describe, expect, it } from "vitest";
import { listSavedSearches } from "@/services/savedSearchService";
import type { AuthSession, SavedSearchRecord } from "@/types/domain";
import { createFakeServiceDeps } from "./fakeServiceDeps";

const records: SavedSearchRecord[] = [
  {
    id: "40000000-0000-0000-0000-000000000001",
    ownerId: "00000000-0000-0000-0000-000000000001",
    name: "Admin pending",
    filters: { status: "PENDING_REVIEW" },
    createdAt: new Date("2026-04-01T12:00:00Z"),
    updatedAt: new Date("2026-04-01T12:00:00Z")
  },
  {
    id: "40000000-0000-0000-0000-000000000002",
    ownerId: "00000000-0000-0000-0000-000000000004",
    name: "Analyst flagged",
    filters: { status: "FLAGGED" },
    createdAt: new Date("2026-04-01T12:00:00Z"),
    updatedAt: new Date("2026-04-01T12:00:00Z")
  }
];

describe("saved search data isolation", () => {
  it("only returns saved searches for the authenticated owner", async () => {
    // This catches a privacy bug where one admin can see another admin's private operational filters.
    const session: AuthSession = {
      userId: "00000000-0000-0000-0000-000000000001",
      role: "ADMIN"
    };
    const deps = createFakeServiceDeps();
    deps.savedSearchRepository.listForOwner = async (ownerId) => records.filter((record) => record.ownerId === ownerId);

    const result = await listSavedSearches(session, deps);

    expect(result).toHaveLength(1);
    expect(result[0].ownerId).toBe(session.userId);
    expect(result[0].name).toBe("Admin pending");
  });
});
