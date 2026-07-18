# Guided Reading Path

## Step 1 — src/app/api/session/route.ts
**Why read this:** It shows how the app creates and clears trusted sessions without putting auth logic in React.
**What to look for:** The `POST` handler maps a requested role through `getDemoSessionForRole()` and writes the signed cookie.
**What to trace:** Called by `src/hooks/useAdminSession.ts`; calls `src/lib/auth/demoUsers.ts`, `src/lib/auth/session.ts`, and `src/lib/http/body.ts`.
**What a junior would likely miss:** The server, not the browser, decides the final identity payload.

## Step 2 — src/lib/auth/session.ts
**Why read this:** This is the real auth boundary.
**What to look for:** `requireSession()`, `createSessionCookieHeader()`, and the HMAC verification path.
**What to trace:** Called by every protected route in `src/app/api/**`; used by `tests/unit/authPermission.test.ts`.
**What a junior would likely miss:** Parsing a cookie is not enough; the signature check is the trust boundary.

## Step 3 — src/lib/auth/roles.ts
**Why read this:** It centralizes the RBAC model.
**What to look for:** `rolePermissions` and `requirePermission()`.
**What to trace:** Called from `src/services/postingService.ts`, `src/services/moderationService.ts`, and `src/services/savedSearchService.ts`.
**What a junior would likely miss:** Role checks belong in reusable guards, not scattered across handlers and buttons.

## Step 4 — src/app/api/postings/[postingId]/decision/route.ts
**Why read this:** It is the cleanest example of the request boundary.
**What to look for:** Session check, `readJsonBody()`, Zod parsing, then one service call.
**What to trace:** Called by `src/hooks/usePostings.ts`; calls `src/lib/auth/session.ts`, `src/lib/http/body.ts`, `src/lib/validation/postingSchemas.ts`, and `src/services/postingService.ts`.
**What a junior would likely miss:** The route accepts a command (`APPROVE`, `REJECT`, `FLAG`), not an arbitrary next status.

## Step 5 — src/lib/validation/postingSchemas.ts
**Why read this:** It shows what is validated before business logic runs.
**What to look for:** `postingDecisionSchema` and the discriminated union around `action`.
**What to trace:** Used by posting routes in `src/app/api/postings/route.ts` and `src/app/api/postings/[postingId]/decision/route.ts`.
**What a junior would likely miss:** The API boundary must reject impossible combinations like `APPROVE` with moderation fields.

## Step 6 — src/services/postingService.ts
**Why read this:** This is the main workflow file.
**What to look for:** `decidePosting()`, `assertPostingDecisionAllowed()`, and the transaction block.
**What to trace:** Called by posting routes; calls `src/lib/auth/roles.ts`, `src/repositories/postingRepository.ts`, `src/repositories/moderationCaseRepository.ts`, and `src/repositories/auditLogRepository.ts`.
**What a junior would likely miss:** The conditional write is there to reject stale reviewer decisions, not for stylistic neatness.

## Step 7 — src/repositories/postingRepository.ts
**Why read this:** It contains the actual queue query and the guarded status update.
**What to look for:** `listPostings()` and `updatePostingDecision()`.
**What to trace:** Called by `src/services/postingService.ts`; calls Prisma through `src/repositories/prisma.ts`.
**What a junior would likely miss:** The repository owns query shape and optimistic concurrency, not the service.

## Step 8 — src/repositories/unitOfWork.ts
**Why read this:** It explains how services get transaction-scoped repositories.
**What to look for:** `createRepositorySet()` and `withRepositoryTransaction()`.
**What to trace:** Called by `src/services/serviceDeps.ts`; used by all service files.
**What a junior would likely miss:** Passing transaction-scoped repositories is safer than letting nested code reach for the global Prisma client.

## Step 9 — src/services/moderationService.ts
**Why read this:** It shows another explicit workflow with terminal state protection.
**What to look for:** `resolveModerationCase()`.
**What to trace:** Called by `src/app/api/moderation/[caseId]/route.ts`; calls `src/repositories/moderationCaseRepository.ts` and `src/repositories/auditLogRepository.ts`.
**What a junior would likely miss:** Resolved and dismissed cases are treated as terminal on purpose.

## Step 10 — src/services/savedSearchService.ts
**Why read this:** It is the smallest clear example of ownership-scoped CRUD.
**What to look for:** `listSavedSearches()` and `updateSavedSearch()`.
**What to trace:** Called by saved-search routes; calls `src/repositories/savedSearchRepository.ts`.
**What a junior would likely miss:** Owner id comes from the session, never the request body.

## Step 11 — src/components/dashboard/AdminDashboard.tsx
**Why read this:** It shows how the UI depends on trusted backend state rather than pretending auth is just local React state.
**What to look for:** `useAdminSession()`, `useSetAdminSession()`, and the conditional render between sign-in and dashboard panels.
**What to trace:** Calls `src/hooks/useAdminSession.ts`, `src/components/dashboard/PostingQueue.tsx`, `src/components/dashboard/ModerationPanel.tsx`, and `src/components/dashboard/SavedSearchesPanel.tsx`.
**What a junior would likely miss:** The role buttons mutate the server-side session, not just client view state.

## Step 12 — tests/unit/authPermission.test.ts
**Why read this:** It proves the protected write path is enforced at the route boundary.
**What to look for:** The signed cookie setup and the `403` assertion.
**What to trace:** Calls `src/app/api/postings/[postingId]/decision/route.ts`, which flows into `src/services/postingService.ts`.
**What a junior would likely miss:** Good auth tests exercise the full protected path, not just the role map in isolation.
