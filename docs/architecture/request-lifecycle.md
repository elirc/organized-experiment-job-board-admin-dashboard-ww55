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
