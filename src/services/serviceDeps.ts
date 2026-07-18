/**
 * What this file does:
 * Provides default service dependencies and a transaction runner for production code.
 *
 * What calls it:
 * Domain services under `src/services/*Service.ts` use `defaultServiceDeps` unless tests inject fakes.
 *
 * What it calls:
 * `src/repositories/unitOfWork.ts` for default repositories and transaction-scoped repository sets.
 *
 * Junior pitfall:
 * Hard-coding Prisma clients inside service functions, which makes business logic hard to unit test.
 */

import { defaultRepositories, type RepositorySet, withRepositoryTransaction } from "@/repositories/unitOfWork";

export type ServiceDeps = RepositorySet & {
  runInTransaction<T>(callback: (repositories: RepositorySet) => Promise<T>): Promise<T>;
};

// ⚠️ SENIOR NOTE: This small seam keeps tests focused on business rules without requiring a live PostgreSQL database.
export const defaultServiceDeps: ServiceDeps = {
  ...defaultRepositories,
  runInTransaction: withRepositoryTransaction
};
