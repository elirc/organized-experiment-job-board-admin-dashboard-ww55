# Request Lifecycle

Request: Load the posting review queue
1. `src/app/api/postings/route.ts` - `GET` parses query params and calls `requireSession()`
2. `src/lib/auth/session.ts` - `requireSession()` verifies the signed admin cookie
3. `src/lib/validation/postingSchemas.ts` - `postingListQuerySchema.parse()` validates filters
4. `src/services/postingService.ts` - `listPostingQueue()` checks `posting.read`
5. `src/repositories/postingRepository.ts` - `listPostings()` builds Prisma `where`, runs `findMany()` and `count()`
6. Returns `200` with `{ items, page, pageSize, total }`

Request: Flag a posting for moderation
1. `src/app/api/postings/[postingId]/decision/route.ts` - `POST` verifies session and reads JSON via `readJsonBody()`
2. `src/lib/auth/session.ts` - `requireSession()` verifies the signed admin cookie
3. `src/lib/http/body.ts` - `readJsonBody()` rejects malformed JSON before schema validation
4. `src/lib/validation/postingSchemas.ts` - `postingDecisionSchema.parse()` enforces the `FLAG` payload shape
5. `src/services/postingService.ts` - `decidePosting()` checks `posting.decide`, validates the current state, and opens a transaction
6. `src/repositories/postingRepository.ts` - `findPostingById()` reads the current posting
7. `src/repositories/postingRepository.ts` - `updatePostingDecision()` conditionally updates by `id` and `expectedCurrentStatus`
8. `src/repositories/moderationCaseRepository.ts` - `createCase()` creates the moderation case
9. `src/repositories/auditLogRepository.ts` - `createAuditLog()` records `POSTING_FLAGGED`
10. Returns `200` with `{ posting, moderationCase }`

Request: Save a private posting filter
1. `src/app/api/saved-searches/route.ts` - `POST` verifies session and parses JSON
2. `src/lib/auth/session.ts` - `requireSession()` verifies the signed admin cookie
3. `src/lib/http/body.ts` - `readJsonBody()` ensures malformed JSON becomes a 400
4. `src/lib/validation/savedSearchSchemas.ts` - `createSavedSearchSchema.parse()` validates `name` and `filters`
5. `src/services/savedSearchService.ts` - `createSavedSearch()` checks `savedSearch.writeOwn`
6. `src/repositories/savedSearchRepository.ts` - `createForOwner()` stores the row with `ownerId = session.userId`
7. `src/repositories/auditLogRepository.ts` - `createAuditLog()` records `SAVED_SEARCH_CREATED`
8. Returns `201` with `{ savedSearch }`

Request: Reject an analyst trying to approve a posting
1. `src/app/api/postings/[postingId]/decision/route.ts` - `POST` verifies session and parses the decision payload
2. `src/lib/auth/session.ts` - `requireSession()` accepts the signed analyst cookie
3. `src/lib/validation/postingSchemas.ts` - `postingDecisionSchema.parse()` accepts the body shape
4. `src/services/postingService.ts` - `decidePosting()` calls `requirePermission(session, "posting.decide")`
5. `src/lib/auth/roles.ts` - `requirePermission()` throws `ForbiddenError` for role `ANALYST`
6. `src/lib/http/withApiHandler.ts` - catches the error and maps it through `errorToResponse()`
7. Returns `403` with `{ error: { code: "FORBIDDEN", ... } }`

## Ordering corrections

Two of the traces above list steps out of order:

- **Load the posting review queue:** the route calls `requireSession()` first (`src/app/api/postings/route.ts:26`) and parses query parameters second (`:27`). An unauthenticated request with bad parameters gets a 401, not a 400.
- **Flag a posting:** `decidePosting()` checks the permission (`src/services/postingService.ts:96`), then opens the transaction (`:98`), then reads and validates the state **inside** it (`:99-104`). It does not validate the state and then open the transaction.

## The decision request, line by line

1. `src/app/api/postings/[postingId]/decision/route.ts:30` wraps the handler in `withApiHandler` (`src/lib/http/withApiHandler.ts:19-28`). Every throw becomes `errorToResponse()`.
2. `:31` `requireSession(request)`, which runs `getOptionalSession()` (`src/lib/auth/session.ts:134-137`), which runs `parseVerifiedSession()` (`:62-94`). On failure: 401 `UNAUTHORIZED`.
3. `:32` `readJsonBody()` (`src/lib/http/body.ts:17-24`). On failure: 400 `INVALID_JSON`.
4. `:32` `postingDecisionSchema.parse` is a discriminated union on `action` (`src/lib/validation/postingSchemas.ts:66-70`). `REJECT` needs a reason of 10-1000 characters (`:54-57`). `FLAG` needs a `moderationReason` enum and notes of 10-1000 characters (`:59-63`). `APPROVE`'s reason is optional, at most 500 (`:49-52`). On failure: 400 `VALIDATION_ERROR` with `details: error.flatten()`.
5. `:33` `await context.params`. The params object is a Promise, as Next 16 requires (`:24-28`).
6. `:36` `decidePosting(session, postingId, input)`.
7. `postingService.ts:96` `requirePermission(session, "posting.decide")` (`src/lib/auth/roles.ts:38-43`). On failure: 403 `FORBIDDEN`.
8. `:98` opens the transaction. `:99` re-reads the posting. A missing posting gives 404 `NOT_FOUND` (`:100-102`).
9. `:104` checks the matrix. On failure: 409 `INVALID_STATE_TRANSITION`.
10. `:106-107` computes the next status and `decisionReason`. For `FLAG`, the notes become the posting's `decisionReason`.
11. `:109-115` conditional update. If another writer changed the row, `:118-122` returns a 409 with "changed after review began".
12. `:124-132` creates the case for `FLAG`. `:134-144` writes the audit row.
13. `route.ts:37` `jsonResponse(result)` returns **200** with `{ posting, moderationCase? }`. `POST /api/postings` is the only route that returns 201 (`src/app/api/postings/route.ts:39`).

## Error envelope (`src/lib/http/errors.ts:56-94`)

| Thrown | Status | Body `error` |
| --- | --- | --- |
| `ZodError` | 400 | `{ code: "VALIDATION_ERROR", message: "Request validation failed", details: flatten() }` |
| `AppError` subclasses | 401, 403, 404, 409, or 400 (`INVALID_JSON`) | `{ code, message, details }` |
| anything else | 500 | `{ code: "INTERNAL_SERVER_ERROR", message: "Something went wrong" }`, after `console.error(error)` (`:84`) |

The client (`src/hooks/apiClient.ts:50-54`) throws `ApiClientError(message, status, code)`. Unlike a bare `Error`, it keeps the status and code for the UI. The UI never reads `details`, so field-level Zod errors are not shown.

## Debugging scenarios

**Every write returns 500 right after a fresh clone.** `AuditLog.actorId` and `JobPosting.submittedById` are foreign keys to `User`. If the seed has not run, the demo cookie's `userId` (`src/lib/auth/demoUsers.ts:20`, and the others) does not exist. The first insert fails, and the transaction rolls back. Reads work because they insert nothing. The fix is `npm run prisma:seed`. The server log shows the Prisma foreign-key error, because `errorToResponse` logs unknown errors.

**Clicking Approve twice quickly gives a 409 on the second click.** That is expected. The first decision moved the posting out of `PENDING_REVIEW`. The second either fails the matrix (`postingService.ts:104`) or, if both requests were in flight together, the conditional update (`:118-122`). Both return 409 `INVALID_STATE_TRANSITION`, with different messages.

**Resolve and Dismiss clicked together both succeed.** This is finding N3. The case guard runs outside the transaction, and the update is unconditional. Look for two audit rows on the same case id, with `previousStatus: "OPEN"` and different `nextStatus` values.

**A saved search with a moderation-status filter does nothing.** `moderationStatus` is valid in saved-search filters (`src/lib/validation/savedSearchSchemas.ts:24`), but `postingListQuerySchema` has no such key (`postingSchemas.ts:24-32`). Zod strips it when the restored filters reach `GET /api/postings`.

**Signed in, but every request returns 401 after a server restart.** Check whether `AUTH_SESSION_SECRET` changed between processes, or is set in one process and unset in another. The HMAC no longer matches, so `parseVerifiedSession` returns `null` (`session.ts:76-78`). Signing in again issues a cookie under the current secret.

**The queue does not change when you type in the search box.** Check the network tab. `toQueryString` (`src/hooks/usePostings.ts:22-32`) drops empty values, and so does the server (`src/lib/http/query.ts:4-6`). Each keystroke changes the React Query key (`usePostings.ts:38`), so a request should fire. If none fires, the component's `filters` prop is not updating (`src/components/dashboard/PostingQueue.tsx:66`).
