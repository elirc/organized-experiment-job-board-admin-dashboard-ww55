# Concepts Demonstrated

## Service Layer
Where to look: `src/services/postingService.ts` - `decidePosting()` owns the posting review workflow instead of the route or React component.
Also see: `src/services/moderationService.ts` for a second workflow service.
Risk if wrong: Business rules get duplicated across routes and UI code, which makes permission and state bugs hard to audit.

## Repository Pattern
Where to look: `src/repositories/postingRepository.ts` - `listPostings()` and `updatePostingDecision()` isolate Prisma query shapes.
Also see: `src/repositories/savedSearchRepository.ts` for owner-scoped CRUD.
Risk if wrong: Data access rules leak across the codebase and drift over time.

## Zod Validation Boundary
Where to look: `src/lib/validation/postingSchemas.ts` - `postingDecisionSchema.parse()` rejects invalid command shapes before `decidePosting()`.
Also see: `src/lib/http/body.ts` for malformed JSON rejection before Zod.
Risk if wrong: Service code starts defending against impossible payload combinations instead of real business cases.

## Auth Session Flow
Where to look: `src/app/api/session/route.ts` - `POST` issues a signed session cookie, and `src/lib/auth/session.ts` - `requireSession()` verifies it.
Also see: `src/hooks/useAdminSession.ts` for the client-side bootstrap of that flow.
Risk if wrong: The browser can forge identity or the UI can drift from the backend session.

## Role-Based Access Control
Where to look: `src/lib/auth/roles.ts` - `rolePermissions` and `requirePermission()`.
Also see: `src/services/postingService.ts` and `src/services/moderationService.ts` for enforcement points.
Risk if wrong: Read-only roles gain write access or legitimate operators lose needed access.

## Status And State Transitions
Where to look: `src/services/postingService.ts` - `assertPostingDecisionAllowed()` plus the guarded branch in `decidePosting()`.
Also see: `src/services/moderationService.ts` - `resolveModerationCase()` prevents terminal-to-terminal rewrites.
Risk if wrong: Review history becomes inconsistent and downstream reporting cannot trust entity state.

## Audit Logging
Where to look: `src/repositories/auditLogRepository.ts` - `createAuditLog()` persists sensitive actions.
Also see: `src/services/postingService.ts`, `src/services/moderationService.ts`, and `src/services/savedSearchService.ts` for write sites.
Risk if wrong: Security-sensitive actions happen without traceability.

## Optimistic Concurrency
Where to look: `src/repositories/postingRepository.ts` - `updatePostingDecision()` updates by both `id` and `expectedCurrentStatus`.
Also see: `src/services/postingService.ts` for the stale-review conflict path.
Risk if wrong: Two reviewers can overwrite each other's decisions silently.

## Transaction Boundary
Where to look: `src/repositories/unitOfWork.ts` - `withRepositoryTransaction()`.
Also see: `src/services/serviceDeps.ts` where transaction-backed repositories are injected into services.
Risk if wrong: Posting updates, moderation-case creation, and audit writes can partially commit.

## Data Isolation By Ownership
Where to look: `src/services/savedSearchService.ts` - `listSavedSearches()` passes `session.userId` down to the repository.
Also see: `src/repositories/savedSearchRepository.ts` for owner-scoped `where` clauses in `listForOwner()`, `updateOwned()`, and `deleteOwned()`.
Risk if wrong: One admin can read or mutate another admin's private searches.

## Multi-Tenancy Deferred By Design
Where to look: `docs/architecture/auth-and-permissions.md` - the "Multi-Tenancy Status" section describes how tenant scoping would be layered in.
Also see: `src/repositories/postingRepository.ts` and `src/repositories/savedSearchRepository.ts` for the seams where tenant filters would be added.
Risk if wrong: A future tenant rollout could require invasive rewrites instead of centralized repository changes.

---

# How each concept actually behaves in this code

Line numbers below are verified against the current files.

## Service layer: functions with injectable dependencies

Services are plain exported functions whose last parameter is `deps: ServiceDeps = defaultServiceDeps` (`src/services/postingService.ts:59`, `:68`, `:94`; `moderationService.ts:25`, `:35`; `savedSearchService.ts:23`, `:34`, `:57`, `:82`). Tests pass `createFakeServiceDeps()` (`tests/unit/fakeServiceDeps.ts:27-60`) without module mocking. Every service, not just one, is testable this way.

## Repository pattern: factories over a `DbClient`

Each repository is `createXRepository(client: DbClient = prisma)`. `DbClient` is `PrismaClient | Prisma.TransactionClient` (`src/repositories/dbClient.ts:4`). The same code therefore runs against the global client or a transaction client. Repositories return mapped domain shapes (`toListItem`, `toDetail`, `toRecord`), not raw Prisma rows. That is why `src/types/domain.ts` can avoid importing Prisma (see the note at `:131`).

## Zod validation boundary: commands, not statuses

`postingDecisionSchema` is a discriminated union on `action` (`src/lib/validation/postingSchemas.ts:66-70`). The client sends a command (`APPROVE`, `REJECT`, `FLAG`), and the service maps it to a status (`postingService.ts:106`). The client never names a target status, so it cannot request `ARCHIVED` or `DRAFT`. `readJsonBody` (`src/lib/http/body.ts:17-24`) separates "not JSON" (`INVALID_JSON`) from "wrong shape" (`VALIDATION_ERROR`).

Limit: validation is not repeated on read. Saved-search filters are cast from JSON (`src/repositories/savedSearchRepository.ts:38-43`).

## Auth session flow: signed but not authenticated

The signature check is sound: HMAC, constant-time compare, length guard (`src/lib/auth/session.ts:72-78`). Identity issuance is open to anyone (`src/app/api/session/route.ts:34-50`), the secret has a source-code fallback (`session.ts:32`), and there is no server-side expiry. The original "risk if wrong" line, "the browser can forge identity", is avoided for editing a cookie. It is not avoided for requesting a cookie.

## RBAC: matrix by role, checked in services

`rolePermissions` (`src/lib/auth/roles.ts:18-32`) is keyed by role, the reverse of a permission-keyed matrix. Adding a role forces a complete permission list, because `Record<UserRole, Permission[]>` must have every role. Adding a permission does not force anyone to grant it. `audit.read` exists and is granted to `ADMIN`, but nothing checks it.

The UI does not mirror the matrix. Every role sees the Approve, Reject, Flag, Resolve, and Dismiss buttons (`src/components/dashboard/PostingQueue.tsx:112-155`, `ModerationPanel.tsx:50-79`). An `ANALYST` clicking Approve gets a 403 banner. That is a UX gap, not a security gap: the server is the only enforcement point, which is correct.

## Status and state transitions: two machines, one hardened

- Posting decisions: an explicit matrix (`postingService.ts:28-35`), checked inside the transaction and enforced again by the conditional update. This is hardened.
- Moderation cases: a terminal-state guard (`moderationService.ts:45-47`) outside the transaction, followed by an unconditional update. This is not hardened (finding N3 in `code-review-findings.md`).

## Audit logging: inside the transaction

Every write path calls `createAuditLog` on the transaction-scoped repository. A failed audit insert rolls back the business change, and the reverse also holds. This is the strongest property in the codebase, and it is the main contrast with the sibling repository. What the audit does not capture: `decisionReason` text (only `fromStatus`, `toStatus`, and `moderationCaseId`, at `postingService.ts:139-143`), and sign-in or sign-out events. The session routes write nothing.

## Optimistic concurrency: present on postings only

`updatePostingDecision` (`src/repositories/postingRepository.ts:149-173`) uses `updateMany` with `status: expectedCurrentStatus`, then re-reads. A scratch model run with `node --test` confirms the intended outcome: of two concurrent decisions, one wins and one gets a 409. The re-read uses `findUniqueOrThrow` by id, which is safe because the row was just updated in the same transaction.

## Transaction boundary: real, with one stray read

See "Is the unit of work real?" in `docs/architecture/domain-model.md`. Answer: yes, `prisma.$transaction` with transaction-scoped repositories (`src/repositories/unitOfWork.ts:35-38`). The exception is the moderation guard read.

## Data isolation by ownership: saved searches only

Every saved-search query includes `ownerId` from the session (`savedSearchRepository.ts:50`, `:59-62`, `:82-85`, `:97-100`, `:107-110`). Postings and cases are global to all staff by design.

## Concept check ladder

1. **Goal:** show that a client cannot request `ARCHIVED`. **Check (reading):** no union member of `postingDecisionSchema` maps to it (`postingService.ts:106`).
2. **Goal:** decide which concept is hardened for postings but not for cases. **Check:** optimistic concurrency.
3. **Goal:** find a permission that is granted but never checked. **Check:** search `src/services` for `"audit.read"`. You should find nothing.
