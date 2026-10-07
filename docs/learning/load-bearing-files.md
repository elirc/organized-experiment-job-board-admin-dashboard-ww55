# Load-Bearing Files

## src/lib/auth/session.ts
- What it does: Verifies the signed session cookie and rejects missing or tampered identity.
- What calls it: Every protected route in `src/app/api/postings/route.ts`, `src/app/api/postings/[postingId]/decision/route.ts`, `src/app/api/moderation/route.ts`, `src/app/api/moderation/[caseId]/route.ts`, `src/app/api/saved-searches/route.ts`, and `src/app/api/saved-searches/[searchId]/route.ts`.
- What it calls: Node `crypto` plus `src/lib/http/errors.ts`.
- What would break or become insecure if this file were wrong: Any browser client could forge admin identity and bypass RBAC.
- What a junior engineer would likely miswrite here: Reading role claims from headers or local storage without server verification.

## src/lib/auth/roles.ts
- What it does: Defines the permission matrix and enforces it with `requirePermission()`.
- What calls it: `src/services/postingService.ts`, `src/services/moderationService.ts`, `src/services/savedSearchService.ts`.
- What it calls: `src/lib/http/errors.ts`.
- What would break or become insecure if this file were wrong: Protected endpoints would either leak access or reject legitimate roles inconsistently.
- What a junior engineer would likely miswrite here: Inline `if (role === "ADMIN")` checks spread across unrelated files.

## src/services/postingService.ts
- What it does: Owns posting queue reads, posting creation, approval/rejection/flagging, audit writes, and moderation-case creation.
- What calls it: `src/app/api/postings/route.ts` and `src/app/api/postings/[postingId]/decision/route.ts`.
- What it calls: `src/lib/auth/roles.ts`, `src/repositories/postingRepository.ts`, `src/repositories/moderationCaseRepository.ts`, `src/repositories/auditLogRepository.ts`.
- What would break or become insecure if this file were wrong: Posting workflow rules, race handling, and audit history would drift or silently corrupt.
- What a junior engineer would likely miswrite here: Updating posting status without a transition guard or without a transaction.

## src/repositories/postingRepository.ts
- What it does: Owns queue query shape and optimistic status updates.
- What calls it: `src/services/postingService.ts`.
- What it calls: `src/repositories/prisma.ts`.
- What would break or become insecure if this file were wrong: Pagination could drift from counts, query filters could leak data, and concurrent decisions could overwrite each other.
- What a junior engineer would likely miswrite here: Performing an unconditional `update()` by `id` after reading stale state.

## src/repositories/unitOfWork.ts
- What it does: Creates repository sets around either the shared Prisma client or a transaction client.
- What calls it: `src/services/serviceDeps.ts`.
- What it calls: Repository factories and Prisma `$transaction()`.
- What would break or become insecure if this file were wrong: Multi-write workflows could partially commit or mix transactional and non-transactional clients.
- What a junior engineer would likely miswrite here: Letting nested code fall back to the global Prisma client inside a transaction.

## src/app/api/postings/[postingId]/decision/route.ts
- What it does: Accepts posting decision commands over HTTP.
- What calls it: `src/hooks/usePostings.ts`, and indirectly `src/components/dashboard/PostingQueue.tsx`.
- What it calls: `src/lib/auth/session.ts`, `src/lib/http/body.ts`, `src/lib/validation/postingSchemas.ts`, `src/services/postingService.ts`.
- What would break or become insecure if this file were wrong: Clients could bypass validation or target the wrong posting id.
- What a junior engineer would likely miswrite here: Accepting arbitrary next status from the body instead of a validated command.

## src/services/savedSearchService.ts
- What it does: Owns owner-scoped saved-search CRUD and audit logging.
- What calls it: `src/app/api/saved-searches/route.ts` and `src/app/api/saved-searches/[searchId]/route.ts`.
- What it calls: `src/lib/auth/roles.ts`, `src/repositories/savedSearchRepository.ts`, `src/repositories/auditLogRepository.ts`.
- What would break or become insecure if this file were wrong: One admin could see or mutate another admin's saved searches.
- What a junior engineer would likely miswrite here: Accepting `ownerId` from the request body instead of using `session.userId`.

## src/repositories/savedSearchRepository.ts
- What it does: Enforces owner scoping on every saved-search query and write.
- What calls it: `src/services/savedSearchService.ts`.
- What it calls: `src/repositories/prisma.ts`.
- What would break or become insecure if this file were wrong: Ownership isolation for saved searches would be lost.
- What a junior engineer would likely miswrite here: Re-reading or deleting by `id` alone after an owner-scoped write.

## src/hooks/useAdminSession.ts
- What it does: Boots the current session and changes it through the `/api/session` endpoint.
- What calls it: `src/components/dashboard/AdminDashboard.tsx`.
- What it calls: `src/hooks/apiClient.ts` and `src/app/api/session/route.ts`.
- What would break or become insecure if this file were wrong: The UI could drift from the backend session or keep stale protected caches after sign-out.
- What a junior engineer would likely miswrite here: Switching roles only in React state without clearing or rekeying protected queries.

## src/lib/validation/postingSchemas.ts
- What it does: Defines the posting query, create, and decision schemas.
- What calls it: Posting route files under `src/app/api/postings`.
- What it calls: Zod and enum arrays from `src/types/domain.ts`.
- What would break or become insecure if this file were wrong: Invalid commands or ambiguous rejection/flag payloads would reach service code.
- What a junior engineer would likely miswrite here: Treating validation as a UI-only concern.

---

## Verified anchors and corrections for the files above

### `src/lib/auth/session.ts`
- Anchors: secret `:32`, `parseCookieHeader` `:46-60`, `parseVerifiedSession` `:62-94`, `createSessionCookieHeader` `:108-119`, `requireSession` `:143-152`.
- Correction to "what would break": the file already allows a forged admin identity whenever `AUTH_SESSION_SECRET` is unset. The fallback literal is the key. It also never expires a cookie on the server. These are the two edits that matter most before any deployment.
- `getOptionalSessionFromCookieStore` (`:139-141`) has no caller.

### `src/lib/auth/roles.ts`
- Anchors: matrix `:18-32`, `hasPermission` `:34-36`, `requirePermission` `:38-43`.
- `audit.read` is granted to `ADMIN` (`:27`) and never checked.
- `ADMIN` and `REVIEWER` hold both `posting.create` and `posting.decide`, so one person can submit and approve the same posting.

### `src/services/postingService.ts`
- Anchors: matrix `:28-35`, `assertPostingDecisionAllowed` `:37-42`, `decidePosting` `:90-148`, the transaction from `:98`.
- The transition guard **and** the transaction are both present, so the "junior miswrite" warning is already handled here.

### `src/repositories/postingRepository.ts`
- Anchors: `buildPostingWhere` `:36-50`, `listPostings` `:97-119`, conditional `updatePostingDecision` `:149-173`.
- `buildPostingWhere` passes `undefined` for absent filters. Prisma treats `undefined` as "no condition", which is what makes the optional filters work. Passing `null` would mean `IS NULL`.

### `src/repositories/unitOfWork.ts`
- Anchors: `createRepositorySet` `:22-29`, `withRepositoryTransaction` `:35-38`.
- Load-bearing for **every** write. A regression here, such as passing `prisma` instead of `transactionClient` at `:37`, would compile cleanly and silently remove atomicity from six service functions.

### `src/app/api/postings/[postingId]/decision/route.ts`
- Anchors: session `:31`, body and schema `:32`, params `:33`, service `:36`.

### `src/services/savedSearchService.ts` and `src/repositories/savedSearchRepository.ts`
- Every repository call includes `ownerId` (`savedSearchRepository.ts:50`, `:59-62`, `:71`, `:82-85`, `:97-100`, `:107-110`). The "junior miswrite" (re-reading by id alone) was present in an earlier revision and has been fixed. See `code-review-findings.md`.

### `src/hooks/useAdminSession.ts`
- Sign-out **removes** protected queries (`:58-60`). Sign-in only invalidates them (`:40-42`). Query keys include `session.role` (`src/hooks/usePostings.ts:38`, `src/hooks/useModerationCases.ts:27`) or `session.userId` (`src/hooks/useSavedSearches.ts:28`). A role switch therefore lands on fresh cache keys rather than showing the previous role's data.

## Files the original list missed

### `src/services/moderationService.ts`
- What it does: lists cases and resolves or dismisses them.
- Why it is load-bearing: it is the only workflow whose guard read is outside the transaction (`:39-47` versus `:49`). Fix this file first if you work on concurrency.

### `src/lib/http/errors.ts`
- What it does: defines `AppError` and its subclasses, plus `errorToResponse()` (`:56-94`).
- Why it is load-bearing: it decides what clients see. Unknown errors are logged with `console.error` and masked (`:83-93`). Changing the `ZodError` branch changes every 400 body.

### `src/lib/auth/demoUsers.ts`
- What it does: maps role to a fixed identity (`:18-39`).
- Why it is load-bearing: combined with the open `POST /api/session`, this file is the whole sign-in system. Its ids must match `prisma/seed.ts:21-24`, or every audited write fails its foreign key.

### `tests/unit/fakeServiceDeps.ts`
- What it does: provides fake repositories and a pass-through `runInTransaction` (`:54`).
- Why it is load-bearing for tests: every service test inherits its assumption that the transaction is just "call the callback". No test can detect a missing rollback.

## Check

**Goal:** confirm that no service uses `deps.*` inside a transaction callback. **Check (reading):** within each `runInTransaction(async (repositories) => ...)` block, every call should be on `repositories.`. Result for the current tree: true for all six blocks (`postingService.ts:72`, `:98`; `moderationService.ts:49`; `savedSearchService.ts:38`, `:61`, `:86`).
