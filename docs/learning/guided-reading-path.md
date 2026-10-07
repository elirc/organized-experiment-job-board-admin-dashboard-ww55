# Guided Reading Path

## Step 1 — src/app/api/session/route.ts
**Why read this:** It shows how the app creates and clears trusted sessions without putting auth logic in React.
**What to look for:** The `POST` handler maps a requested role through `getDemoSessionForRole()` and writes the signed cookie.
**What to trace:** Called by `src/hooks/useAdminSession.ts`; calls `src/lib/auth/demoUsers.ts`, `src/lib/auth/session.ts`, and `src/lib/http/body.ts`.
**What a junior would likely miss:** The server, not the browser, decides the final identity payload.
**Correction:** the server decides the payload, but the browser decides which payload it gets. Any caller can request `ADMIN` (`src/app/api/session/route.ts:34-50`). Read this step as "how a demo sign-in is wired", not as authentication.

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
**Correction:** the schema does not *reject* `{ action: "APPROVE", moderationReason: "SPAM" }`. Each union member is a plain `z.object` (`src/lib/validation/postingSchemas.ts:49-63`), and Zod's default is to **strip** unknown keys, so the extra field is silently dropped and the approval proceeds. The union guarantees that the service never *sees* the impossible combination, which is what matters for service code. Rejecting it outright would need `.strict()` on each member. The same applies to the senior note at `postingSchemas.ts:65`.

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

---

## Goal and Check ladder for each step

**(run)** marks checks executed with `node --test` against scratch copies for this revision (8 of 8 passed; see `testing-rationale.md`). **(reading)** means the answer comes from the cited lines.

**Step 1, session route.**
- Goal: obtain an admin cookie without the UI. Check (reading): one `POST /api/session` with `{"role":"ADMIN"}`. Nothing else is needed (`route.ts:34-50`).

**Step 2, `session.ts`.**
- Goal: prove a tampered role fails. Check (run): pass.
- Goal: prove the fallback secret is a forgery key. Check (run): pass, which confirms the vulnerability.
- Goal: find where expiry is enforced. Check (reading): only `Max-Age` in the header (`:115`). `parseVerifiedSession` (`:62-94`) never looks at time.

**Step 3, `roles.ts`.**
- Goal: find the permission nobody checks. Check (reading): `audit.read` (`:27`).
- Goal: find the separation-of-duties gap. Check (reading): `REVIEWER` holds both `posting.create` and `posting.decide` (`:29`).

**Step 4, decision route.**
- Goal: predict the status for an analyst sending `{}`. Check (reading): 400. The schema at `:32` runs before the service's permission check.

**Step 5, posting schemas.**
- Goal: predict what `APPROVE` plus `moderationReason` does. Check (reading): the field is stripped and the approval succeeds (see the correction above).
- Goal: decide whether seeded company ids pass `companyId: z.string().uuid()`. Check: **not run**, because zod is not installed. See N6 in `code-review-findings.md`.

**Step 6, posting service.**
- Goal: count the legal (status, action) pairs. Check (run): 5 of 18.
- Goal: show the read happens inside the transaction. Check (reading): `:98` opens it, and `:99` reads through `repositories`.

**Step 7, posting repository.**
- Goal: simulate two concurrent decisions. Check (run, model): one is fulfilled and one gets a 409.

**Step 8, `unitOfWork.ts`.**
- Goal: list every transactional service function. Check (reading): six `runInTransaction` call sites (see `load-bearing-files.md`, "Check").

**Step 9, moderation service.**
- Goal: decide whether the terminal guard is race-safe. Check (run, model): no. Concurrent Resolve and Dismiss both succeed (N3).

**Step 10, saved-search service.**
- Goal: confirm the owner cannot be injected. Check (reading): no `ownerId` in `savedSearchSchemas.ts:18-34`, and every repository `where` includes it.

**Step 11, `AdminDashboard.tsx`.**
- Goal: find what an `ANALYST` sees. Check (reading): the same buttons as `ADMIN`. The panels do not branch on role. The server returns 403, and the banner at `PostingQueue.tsx:162` shows it.

**Step 12, auth test.**
- Goal: explain why this test needs `prisma generate`. Check (reading): the import chain ends at `new PrismaClient()` (`src/repositories/prisma.ts:22-26`).

## Senior-level findings index

| ID | Finding | Evidence | Doc |
| --- | --- | --- | --- |
| N1 | Open demo sign-in mints `ADMIN` for any caller | `src/app/api/session/route.ts:34-50` | `code-review-findings.md` |
| N2 | Fallback HMAC secret; no server-side expiry or revocation | `src/lib/auth/session.ts:32`, `:62-94` | same; `architecture/auth-and-permissions.md` |
| N3 | Moderation guard read outside the transaction; unconditional update | `moderationService.ts:39-49`, `moderationCaseRepository.ts:126-127` | `code-review-findings.md`, `architecture/domain-model.md` |
| N4 | Case and posting states unlinked | `postingService.ts:28-35`, `moderationService.ts:49-70` | same |
| N5 | Unused surface: `IN_REVIEW`, `assignedToId`, `audit.read`; create plus decide by one role | `roles.ts:19-29` | same |
| N6 | Seeded ids versus Zod 4 strict UUID (unverified) | `postingSchemas.ts:36`, `prisma/seed.ts:36` | same |
| C1 | "Rejects APPROVE with moderation fields" is false; the fields are stripped | `postingSchemas.ts:49-70` | this doc, Step 5 |
| C2 | Prior review's findings 1, 4, 5, 7, and 8 are fixed; finding 6 is still true | see the table | `code-review-findings.md` |

Verified as real: the unit of work. Posting decisions, creation, saved-search writes, and case resolution writes all commit their audit row in the same Prisma transaction (`src/repositories/unitOfWork.ts:35-38`).

## Scope note (honesty cap)

These docs were asked to grow 5-7x. The codebase is about 3,200 lines and four unit tests. Once every flow is traced to the line, the earlier review re-verified, and the new findings evidenced, the grounded material supports about a 2.2x expansion, from 6,461 words to about 14,500 across these eleven docs. The docs stop there rather than pad. Not verified here: anything that requires installed dependencies (the Vitest suite, `tsc`, `next build`, Zod's UUID behaviour, Postgres locking). Those claims are marked where they appear.
