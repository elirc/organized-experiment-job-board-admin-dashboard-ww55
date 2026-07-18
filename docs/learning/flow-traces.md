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
