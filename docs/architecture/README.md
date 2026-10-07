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

## Route inventory (verified)

Every handler is wrapped by `withApiHandler` and runs on `runtime = "nodejs"`. Seven route files export twelve handlers:

| Method and path | File | Auth | Service, permission |
| --- | --- | --- | --- |
| `GET /api/session` | `src/app/api/session/route.ts:27-32` | none | returns the current session or `null` |
| `POST /api/session` | `:34-50` | **none**; mints a cookie for any demo role | none |
| `DELETE /api/session` | `:52-64` | none | clears the browser cookie |
| `GET /api/postings` | `src/app/api/postings/route.ts:25-32` | `requireSession` | `listPostingQueue`, `posting.read` |
| `POST /api/postings` | `:34-40` | `requireSession` | `createPosting`, `posting.create`, returns 201 |
| `POST /api/postings/[postingId]/decision` | `src/app/api/postings/[postingId]/decision/route.ts:30-38` | `requireSession` | `decidePosting`, `posting.decide` |
| `GET /api/moderation` | `src/app/api/moderation/route.ts:24-31` | `requireSession` | `listModerationCases`, `moderation.read` |
| `PATCH /api/moderation/[caseId]` | `src/app/api/moderation/[caseId]/route.ts:30-38` | `requireSession` | `resolveModerationCase`, `moderation.resolve` |
| `GET`/`POST /api/saved-searches` | `src/app/api/saved-searches/route.ts:24-38` | `requireSession` | list (`savedSearch.readOwn`) / create (`writeOwn`) |
| `PATCH`/`DELETE /api/saved-searches/[searchId]` | `src/app/api/saved-searches/[searchId]/route.ts:30-46` | `requireSession` | update / delete (`writeOwn`) |

There is no employer-facing route, no internal or batch route, no audit-read route (the `audit.read` permission exists in `src/lib/auth/roles.ts:27` without one), and no single-posting `GET`.

## Composition root: `serviceDeps` and `unitOfWork`

Each service function takes a final `deps: ServiceDeps = defaultServiceDeps` argument (for example, `src/services/postingService.ts:94`). `defaultServiceDeps` (`src/services/serviceDeps.ts:22-25`) contains the default repositories plus `runInTransaction`, which is `withRepositoryTransaction` (`src/repositories/unitOfWork.ts:35-38`). Inside a transaction, services must use the `repositories` passed to the callback, not `deps.*`. All current write paths do. The one read outside the transaction that matters is the moderation-case guard. See `domain-model.md`, "Is the unit of work real?".

## What the code does not do (verified gaps)

- **Authentication.** `POST /api/session` issues an `ADMIN` cookie to any caller (`src/app/api/session/route.ts:34-50`). The HMAC secret falls back to a literal in source (`src/lib/auth/session.ts:32`). Cookies carry no expiry that the server checks. See `auth-and-permissions.md`.
- **Atomic moderation-case resolution.** The terminal-state check runs before the transaction, and the update is unconditional (`src/services/moderationService.ts:39-49`, `src/repositories/moderationCaseRepository.ts:126-127`).
- **Linked case and posting state.** Neither resolution nor decision updates the other entity.
- **Reviewer-entered reasons.** The UI sends canned text for every decision and resolution (`src/components/dashboard/PostingQueue.tsx:117`, `:130`, `:147-148`; `src/components/dashboard/ModerationPanel.tsx:58`, `:73`).

## Sibling implementation

The sibling repository `organized-experiment-job-board-admin-dashboard` builds the same product brief differently. It has database-backed hashed sessions, an `EMPLOYER` role with organization-scoped submission, a token-guarded internal digest route, and no transactions. Read it as a contrasting design, not as a copy of this one.
