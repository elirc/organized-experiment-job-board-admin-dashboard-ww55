/**
 * What this file does:
 * Creates a shared Prisma client for repository files.
 *
 * What calls it:
 * Repository factories in `src/repositories/*Repository.ts` import `prisma`.
 *
 * What it calls:
 * `@prisma/client` to connect to PostgreSQL through the generated Prisma client.
 *
 * Junior pitfall:
 * Creating a new PrismaClient inside every request, which exhausts database connections during development and under load.
 */

import { PrismaClient } from "@prisma/client";

const globalForPrisma = globalThis as unknown as {
  prisma?: PrismaClient;
};

// ⚠️ SENIOR NOTE: Next.js hot reload can re-import modules often; this singleton prevents accidental connection storms in dev.
export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: process.env.NODE_ENV === "development" ? ["query", "error", "warn"] : ["error"]
  });

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
}
