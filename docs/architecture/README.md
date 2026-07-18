# Architecture Overview

This project is a Next.js admin dashboard for reviewing job postings, resolving moderation cases, and storing private saved searches. The app is intentionally split into request boundaries, business logic, and query layers so each responsibility is reviewable in isolation.

## Folder Map

- `src/app/`
  - App Router pages and REST endpoints.
  - Example page entry: `src/app/page.tsx` renders `src/components/dashboard/AdminDashboard.tsx`.
  - Example API entry: `src/app/api/postings/route.ts` accepts HTTP input and hands off to the service layer.

- `src/components/dashboard/`
  - Client UI for the admin experience.
  - Example: `src/components/dashboard/PostingQueue.tsx` renders review actions but does not own approval rules.

- `src/hooks/`
  - React Query hooks that translate UI actions into REST calls.
  - Example: `src/hooks/usePostings.ts` calls `/api/postings` and invalidates posting and moderation caches after a decision.

- `src/lib/auth/`
  - Session and RBAC boundary.
  - Example: `src/lib/auth/session.ts` verifies the signed `job_board_admin_session` cookie in `requireSession()`.
  - Example: `src/lib/auth/roles.ts` maps roles to permissions and enforces them with `requirePermission()`.

- `src/lib/http/`
  - HTTP helpers shared across endpoints.
  - Example: `src/lib/http/withApiHandler.ts` catches thrown errors and normalizes responses.
  - Example: `src/lib/http/body.ts` converts malformed JSON into a 400 before Zod runs.

- `src/lib/validation/`
  - Zod schemas for transport boundaries.
  - Example: `src/lib/validation/postingSchemas.ts` owns `postingDecisionSchema`.

- `src/services/`
  - Business logic and workflow/state-transition rules.
  - Example: `src/services/postingService.ts` owns `decidePosting()`.
  - Example: `src/services/savedSearchService.ts` owns owner-scoped saved-search CRUD.

- `src/repositories/`
  - Prisma-backed query and write shapes.
  - Example: `src/repositories/postingRepository.ts` owns `updatePostingDecision()` and the queue list query.
  - Example: `src/repositories/unitOfWork.ts` creates transaction-scoped repository sets.

- `prisma/`
  - Database schema and seed data.
  - `prisma/schema.prisma` defines the relational model.
  - `prisma/seed.ts` creates deterministic demo users, companies, postings, moderation cases, and saved searches.

- `tests/unit/`
  - Focused unit tests around auth, validation, state transitions, and data isolation.
  - Example: `tests/unit/postingService.test.ts` verifies invalid posting transitions are rejected.

## Layer Relationship

Typical request flow:

1. `src/app/api/postings/[postingId]/decision/route.ts`
2. `src/lib/auth/session.ts` via `requireSession()`
3. `src/lib/validation/postingSchemas.ts` via `postingDecisionSchema.parse()`
4. `src/services/postingService.ts` via `decidePosting()`
5. `src/repositories/postingRepository.ts` and `src/repositories/auditLogRepository.ts`
6. JSON response returns to `src/hooks/usePostings.ts`
7. `src/components/dashboard/PostingQueue.tsx` re-renders from React Query state

That separation is the core architecture decision in this codebase: request parsing lives in routes, business rules live in services, and data access lives in repositories.
