/**
 * What this file does:
 * Builds repository sets around either the shared Prisma client or a transaction-scoped client.
 *
 * What calls it:
 * Service files use `defaultRepositories` for simple reads and `withRepositoryTransaction()` for multi-write workflows.
 *
 * What it calls:
 * Repository factory functions and Prisma `$transaction()`.
 *
 * Junior pitfall:
 * Updating multiple tables from a service without a transaction, creating impossible half-finished business states.
 */

import type { DbClient } from "@/repositories/dbClient";
import { createAuditLogRepository } from "@/repositories/auditLogRepository";
import { createModerationCaseRepository } from "@/repositories/moderationCaseRepository";
import { createPostingRepository } from "@/repositories/postingRepository";
import { prisma } from "@/repositories/prisma";
import { createSavedSearchRepository } from "@/repositories/savedSearchRepository";

export function createRepositorySet(client: DbClient = prisma) {
  return {
    postingRepository: createPostingRepository(client),
    moderationCaseRepository: createModerationCaseRepository(client),
    savedSearchRepository: createSavedSearchRepository(client),
    auditLogRepository: createAuditLogRepository(client)
  };
}

export type RepositorySet = ReturnType<typeof createRepositorySet>;

export const defaultRepositories = createRepositorySet(prisma);

export async function withRepositoryTransaction<T>(callback: (repositories: RepositorySet) => Promise<T>): Promise<T> {
  // ⚠️ SENIOR NOTE: Passing transaction-scoped repositories prevents services from accidentally mixing transactional and non-transactional clients.
  return prisma.$transaction(async (transactionClient) => callback(createRepositorySet(transactionClient)));
}
