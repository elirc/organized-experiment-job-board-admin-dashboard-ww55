/**
 * What this file does:
 * Owns saved-search database access and keeps every query scoped to the owning user.
 *
 * What calls it:
 * `src/services/savedSearchService.ts` calls this repository for saved-search CRUD.
 *
 * What it calls:
 * `src/repositories/prisma.ts` and Prisma's `savedSearch` model.
 *
 * Junior pitfall:
 * Querying by saved-search id alone, which lets one admin load or modify another admin's private filters.
 */

import type { Prisma } from "@prisma/client";
import { prisma } from "@/repositories/prisma";
import type { DbClient } from "@/repositories/dbClient";
import type { CreateSavedSearchInput, UpdateSavedSearchInput } from "@/lib/validation/savedSearchSchemas";
import type { SavedSearchFilters, SavedSearchRecord } from "@/types/domain";

export type SavedSearchRepository = {
  listForOwner(ownerId: string): Promise<SavedSearchRecord[]>;
  findOwnedById(searchId: string, ownerId: string): Promise<SavedSearchRecord | null>;
  createForOwner(ownerId: string, input: CreateSavedSearchInput): Promise<SavedSearchRecord>;
  updateOwned(searchId: string, ownerId: string, input: UpdateSavedSearchInput): Promise<SavedSearchRecord | null>;
  deleteOwned(searchId: string, ownerId: string): Promise<boolean>;
};

type SavedSearchRow = {
  id: string;
  ownerId: string;
  name: string;
  filters: Prisma.JsonValue;
  createdAt: Date;
  updatedAt: Date;
};

function toRecord(row: SavedSearchRow): SavedSearchRecord {
  return {
    ...row,
    filters: row.filters as SavedSearchFilters
  };
}

export function createSavedSearchRepository(client: DbClient = prisma): SavedSearchRepository {
  return {
    async listForOwner(ownerId) {
      // ⚠️ SENIOR NOTE: `ownerId` is the data-isolation boundary for saved searches; omitting it leaks private operational workflows.
      const rows = await client.savedSearch.findMany({
        where: { ownerId },
        orderBy: { updatedAt: "desc" }
      });

      return rows.map(toRecord);
    },

    async findOwnedById(searchId, ownerId) {
      const row = await client.savedSearch.findFirst({
        where: {
          id: searchId,
          ownerId
        }
      });

      return row ? toRecord(row) : null;
    },

    async createForOwner(ownerId, input) {
      const row = await client.savedSearch.create({
        data: {
          ownerId,
          name: input.name,
          filters: input.filters
        }
      });

      return toRecord(row);
    },

    async updateOwned(searchId, ownerId, input) {
      const update = await client.savedSearch.updateMany({
        where: {
          id: searchId,
          ownerId
        },
        data: {
          name: input.name,
          filters: input.filters
        }
      });

      if (update.count === 0) {
        return null;
      }

      const row = await client.savedSearch.findFirstOrThrow({
        where: {
          id: searchId,
          ownerId
        }
      });
      return toRecord(row);
    },

    async deleteOwned(searchId, ownerId) {
      const result = await client.savedSearch.deleteMany({
        where: {
          id: searchId,
          ownerId
        }
      });

      return result.count === 1;
    }
  };
}
