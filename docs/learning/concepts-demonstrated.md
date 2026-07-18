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
