# Flow Traces

## Flow: Issue demo session cookie
1. `src/components/dashboard/AdminDashboard.tsx` - role button calls `useSetAdminSession().mutate(option)`
2. `src/hooks/useAdminSession.ts` - `useSetAdminSession()` sends `POST /api/session`
3. `src/app/api/session/route.ts` - `POST` handler
4. `src/lib/http/body.ts` - `readJsonBody()` parses the body
5. `src/app/api/session/route.ts` - `setSessionSchema.parse()` validates `{ role }`
6. `src/lib/auth/demoUsers.ts` - `getDemoSessionForRole()` maps role to seeded user identity
7. `src/lib/auth/session.ts` - `createSessionCookieHeader()` signs the cookie payload
8. Returns `{ session, availableRoles }`

## Flow: Load posting queue
1. `src/components/dashboard/PostingQueue.tsx` - render calls `usePostings(session, filters)`
2. `src/hooks/usePostings.ts` - `usePostings()` sends `GET /api/postings?...`
3. `src/app/api/postings/route.ts` - `GET` handler
4. `src/lib/auth/session.ts` - `requireSession()` verifies the cookie
5. `src/lib/validation/postingSchemas.ts` - `postingListQuerySchema.parse()` validates filters
6. `src/services/postingService.ts` - `listPostingQueue()` checks `posting.read`
7. `src/repositories/postingRepository.ts` - `listPostings()` runs `findMany()` and `count()`
8. Returns `{ items, page, pageSize, total }`

## Flow: Flag posting into moderation
1. `src/components/dashboard/PostingQueue.tsx` - flag button calls `decision.mutate({ postingId, input })`
2. `src/hooks/usePostings.ts` - `usePostingDecision()` sends `POST /api/postings/[postingId]/decision`
3. `src/app/api/postings/[postingId]/decision/route.ts` - `POST` handler
4. `src/lib/auth/session.ts` - `requireSession()` verifies the cookie
5. `src/lib/http/body.ts` - `readJsonBody()` parses transport JSON
6. `src/lib/validation/postingSchemas.ts` - `postingDecisionSchema.parse()`
7. `src/services/postingService.ts` - `decidePosting()` checks permission and transition rules
8. `src/repositories/postingRepository.ts` - `findPostingById()`
9. `src/services/postingService.ts` - `assertPostingDecisionAllowed()`
10. `src/repositories/postingRepository.ts` - `updatePostingDecision()` conditionally updates by current status
11. `src/repositories/moderationCaseRepository.ts` - `createCase()`
12. `src/repositories/auditLogRepository.ts` - `createAuditLog()`
13. Returns `{ posting, moderationCase }`

## Flow: Reject unauthorized posting decision
1. `tests/unit/authPermission.test.ts` - builds a signed analyst cookie and calls `POST`
2. `src/app/api/postings/[postingId]/decision/route.ts` - route parses the request
3. `src/lib/auth/session.ts` - `requireSession()` accepts the analyst session
4. `src/lib/validation/postingSchemas.ts` - `postingDecisionSchema.parse()`
5. `src/services/postingService.ts` - `decidePosting()`
6. `src/lib/auth/roles.ts` - `requirePermission(session, "posting.decide")`
7. `src/lib/http/errors.ts` - `ForbiddenError`
8. `src/lib/http/withApiHandler.ts` - maps to `403`
9. Returns `{ error: { code: "FORBIDDEN" } }`

## Flow: Save a private search
1. `src/components/dashboard/SavedSearchesPanel.tsx` - save button calls `createSearch.mutate({ name, filters })`
2. `src/hooks/useSavedSearches.ts` - `useCreateSavedSearch()` sends `POST /api/saved-searches`
3. `src/app/api/saved-searches/route.ts` - `POST` handler
4. `src/lib/auth/session.ts` - `requireSession()`
5. `src/lib/http/body.ts` - `readJsonBody()`
6. `src/lib/validation/savedSearchSchemas.ts` - `createSavedSearchSchema.parse()`
7. `src/services/savedSearchService.ts` - `createSavedSearch()`
8. `src/repositories/savedSearchRepository.ts` - `createForOwner()`
9. `src/repositories/auditLogRepository.ts` - `createAuditLog()`
10. Returns `{ savedSearch }`

## Flow: Resolve moderation case
1. `src/components/dashboard/ModerationPanel.tsx` - resolve button calls `resolveCase.mutate({ caseId, input })`
2. `src/hooks/useModerationCases.ts` - `useResolveModerationCase()` sends `PATCH /api/moderation/[caseId]`
3. `src/app/api/moderation/[caseId]/route.ts` - `PATCH` handler
4. `src/lib/auth/session.ts` - `requireSession()`
5. `src/lib/http/body.ts` - `readJsonBody()`
6. `src/lib/validation/moderationSchemas.ts` - `resolveModerationCaseSchema.parse()`
7. `src/services/moderationService.ts` - `resolveModerationCase()`
8. `src/repositories/moderationCaseRepository.ts` - `findCaseById()`
9. `src/services/moderationService.ts` - terminal-state guard rejects already closed cases
10. `src/repositories/moderationCaseRepository.ts` - `resolveCase()`
11. `src/repositories/auditLogRepository.ts` - `createAuditLog()`
12. Returns `{ moderationCase }`

Note on steps 8-9: they run **outside** the transaction. Only steps 10-11 are inside `runInTransaction` (`src/services/moderationService.ts:49-70`). See finding N3 in `code-review-findings.md`.

---

## Line-pinned additions

Every line below was re-read from the current files.

## Flow: Become ADMIN with one request (demo sign-in)

1. `src/components/dashboard/AdminDashboard.tsx:55-69` renders one button per role in `demoRoleOptions` (`src/lib/auth/demoUsers.ts:41`). Clicking runs `setSession.mutate(option)` (`:59`).
2. `src/hooks/useAdminSession.ts:32-37` sends `POST /api/session` with `{ role }`.
3. `src/app/api/session/route.ts:35` runs `readJsonBody` and then `setSessionSchema` (`:23-25`). `z.enum(demoRoleOptions)` is the only check.
4. `:36` `getDemoSessionForRole(role)` returns a fixed seeded identity (`demoUsers.ts:44-46`).
5. `:46` sets `Set-Cookie` from `createSessionCookieHeader(session)` (`src/lib/auth/session.ts:108-119`).
6. `useAdminSession.ts:38-43` writes the response into the `["adminSession"]` cache and invalidates `postings`, `moderationCases`, and `savedSearches`.

The same request works from `curl`. No step checks who the caller is.

## Flow: Sign out

1. `AdminDashboard.tsx:70-77`: the Sign out button runs `clearSession.mutate()`.
2. `src/app/api/session/route.ts:52-64` returns `Max-Age=0` for the cookie name (`session.ts:121-132`).
3. `useAdminSession.ts:55-61` sets the session cache to the response and **removes**, rather than invalidates, the three protected query families. A different role signing in next cannot briefly see the old data.

The server keeps no session state, so a copied cookie value stays valid after sign-out.

## Flow: Approve a pending posting

1. `src/components/dashboard/PostingQueue.tsx:117` runs `decision.mutate({ postingId, input: { action: "APPROVE", reason: "Approved from admin review queue." } })`. The reason is hard-coded.
2. `src/hooks/usePostings.ts:43-55` sends `POST /api/postings/{id}/decision`. On success it invalidates `postings` and `moderationCases`.
3. Route, session, body, and schema: as in `docs/architecture/request-lifecycle.md`, "The decision request, line by line".
4. `src/services/postingService.ts:98-147` runs the transaction. The update sets `reviewedById`, `reviewedAt`, and `decisionReason` (`src/repositories/postingRepository.ts:155-160`).
5. The audit row has `action: "POSTING_APPROVED"` (`postingService.ts:44-47`), with metadata `{ fromStatus: "PENDING_REVIEW", toStatus: "APPROVED", moderationCaseId: undefined }`. An `undefined` value is dropped when Prisma serializes the JSON.

## Flow: Approve a flagged posting (the open case is left behind)

1. The posting is `FLAGGED` with an `OPEN` case. That is the seed state (`prisma/seed.ts:79-120`).
2. `APPROVE` is allowed from `FLAGGED` (`postingService.ts:33`), so the posting becomes `APPROVED`.
3. Nothing touches `ModerationCase`. `GET /api/moderation?status=OPEN` still returns the case (`src/components/dashboard/ModerationPanel.tsx:26`). A moderator can then resolve it, which records a resolution for a posting that is already live.

## Flow: Load moderation cases

1. `ModerationPanel.tsx:26` calls `useModerationCases(session, "OPEN")`, with query key `["moderationCases", role, "OPEN"]` (`src/hooks/useModerationCases.ts:23-30`).
2. `src/app/api/moderation/route.ts:25-26`: session, then `moderationListQuerySchema` (`src/lib/validation/moderationSchemas.ts:18-24`). `page` and `pageSize` are coerced from strings, and the maximum page size is 50.
3. `src/services/moderationService.ts:27`: `moderation.read`.
4. `src/repositories/moderationCaseRepository.ts:77-99` runs `findMany` and `count` in parallel with the same `where`. The include selects only the posting title and company name (`:34-46`), which avoids a per-row lookup.
5. Ordering is `status asc, createdAt desc` (`:86`). Prisma orders enum columns by the database's enum order (`OPEN`, `IN_REVIEW`, `RESOLVED`, `DISMISSED`), not alphabetically. That behavior is not exercised by any test here.

## Flow: Restore a saved search

1. `src/components/dashboard/SavedSearchesPanel.tsx:85` runs `onApply(search.filters)`.
2. `AdminDashboard.tsx:37-40` replaces the filters with `{ ...savedFilters, page: 1, pageSize: 20 }`.
3. `src/hooks/usePostings.ts:22-32` serializes every defined, non-empty value, including `moderationStatus` if it is present.
4. `src/lib/http/query.ts:1-10` builds a plain object, and `postingListQuerySchema` strips unknown keys. The rest of the restore works as expected.

## Trace exercises

1. **Goal:** list the handlers that return 201. **Check:** search for `, 201)`. Expected: `src/app/api/postings/route.ts:39` and `src/app/api/saved-searches/route.ts:37`.
2. **Goal:** find which step of the flag flow guarantees the case and the status change commit together. **Check:** both use `repositories` from the same `runInTransaction` callback (`postingService.ts:98`, `:109`, `:126`).
3. **Goal:** explain why the sign-out flow removes queries instead of invalidating them. **Check:** an invalidate would refetch under the cleared cookie and briefly show stale data or 401 errors. Removing the queries drops the data outright.
4. **Goal:** predict the UI after a 409 on Approve. **Check:** `usePostingDecision` has no `onError`, but `PostingQueue.tsx:162` renders `decision.error.message` in a banner. You see the server's message, for example "Cannot approve a posting while it is APPROVED". Zod `details` are never shown.
