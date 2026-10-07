# Build Journal

## Stage 1 - Choose the backbone
- Built the relational domain in `prisma/schema.prisma` around `User`, `Company`, `JobPosting`, `ModerationCase`, `SavedSearch`, and `AuditLog`.
- Chose Prisma over Drizzle because the project benefits from explicit relational modeling, transaction support, and readable generated model types for a CRUD-heavy admin surface.
- Why this matters: the schema decides whether the rest of the app reads like explicit workflow code or ad hoc JSON plumbing.

## Stage 2 - Draw hard boundaries
- Built `src/lib/auth/session.ts`, `src/lib/auth/roles.ts`, `src/lib/http/withApiHandler.ts`, and `src/lib/validation/*.ts`.
- Switched auth from browser-forged headers to a signed cookie issued in `src/app/api/session/route.ts`.
- Why this matters: request parsing, auth, and validation need to fail early and consistently before business logic runs.

## Stage 3 - Put workflow logic behind services
- Built `src/services/postingService.ts`, `src/services/moderationService.ts`, and `src/services/savedSearchService.ts`.
- Added transaction wiring in `src/repositories/unitOfWork.ts`.
- Added optimistic concurrency in `src/repositories/postingRepository.ts` so stale reviewer decisions become explicit conflicts.

## Stage 4 - Wire the operator UI
- Built `src/components/dashboard/AdminDashboard.tsx`, `PostingQueue.tsx`, `ModerationPanel.tsx`, and `SavedSearchesPanel.tsx`.
- Added React Query hooks in `src/hooks/useAdminSession.ts`, `usePostings.ts`, `useModerationCases.ts`, and `useSavedSearches.ts`.
- Why this matters: the frontend stays thin and operational, while backend rules remain the source of truth.

## Stage 5 - Verify and teach
- Added focused tests under `tests/unit/`.
- Added architecture and learning docs under `docs/architecture/` and `docs/learning/`.
- Ran `npm run prisma:generate`, `npm run typecheck`, `npm test`, and `npm run build`.

## Major Decisions

### Decision: Prisma vs Drizzle
Why it matters: the ORM choice shapes schema readability, migration ergonomics, and how obvious relational queries are to a junior reader.

Options:
- Prisma
  - Pros: strong relational schema DSL, generated client, straightforward transactions, approachable for CRUD-heavy admin apps
  - Cons: generated client step, more abstraction than raw SQL
  - Likely future pain: client generation needs to stay in sync with schema changes
- Drizzle
  - Pros: TypeScript-native schema definitions, closer-to-SQL feel
  - Cons: this project would need more hand-authored relational query plumbing to stay equally readable
  - Likely future pain: service and repository examples become denser for learners

Choice: Prisma

Why this choice won:
`prisma/schema.prisma` plus repository files like `src/repositories/postingRepository.ts` make the data model and query layer easier to read quickly in a teaching-oriented CRUD app.

What junior/mid/senior engineers notice:
- Junior: generated model access feels easier to use safely.
- Mid: transactions and includes are cleaner to reason about.
- Senior: the repository boundary keeps Prisma-specific choices out of UI and service files.

### Decision: REST routes vs Server Actions
Why it matters: request boundaries are part of the learning artifact here.

Options:
- REST routes in `src/app/api/*`
  - Pros: explicit HTTP boundary, easy to trace request lifecycle, reusable from tests
  - Cons: more files than inlined server actions
- Server Actions
  - Pros: less boilerplate for small forms
  - Cons: less explicit transport boundary, weaker fit for teaching request flow and role enforcement
- tRPC
  - Pros: end-to-end typing
  - Cons: introduces another abstraction layer that is not necessary for this admin surface

Choice: REST routes

Why this choice won:
Files like `src/app/api/postings/[postingId]/decision/route.ts` and `src/lib/validation/postingSchemas.ts` make the request path concrete and reviewable.

What junior/mid/senior engineers notice:
- Junior: easier to follow one request step by step.
- Mid: validation and auth sit in predictable places.
- Senior: the boundary is future-proof for background jobs, other clients, or external integrations.

### Decision: Signed cookie demo auth vs browser-sent headers
Why it matters: the original browser-header session flow looked like auth but was not trustworthy.

Options:
- Browser-sent `x-user-role` headers
  - Pros: fast to scaffold
  - Cons: completely forgeable by the client
  - Likely future pain: false sense of security and useless permission tests
- Signed HttpOnly cookie
  - Pros: server-owned trust boundary, still lightweight for a demo
  - Cons: slightly more setup
  - Likely future pain: eventually needs full identity provider integration
- Full auth provider
  - Pros: strongest realism
  - Cons: heavier than needed for this project scope

Choice: signed HttpOnly cookie in `src/lib/auth/session.ts`

Why this choice won:
It keeps the demo simple while still forcing the backend to be the source of truth for identity.

What junior/mid/senior engineers notice:
- Junior: auth is not just a UI state problem.
- Mid: the server maps roles to trusted sessions.
- Senior: this is the smallest acceptable trust boundary for a demo admin app.

### Decision: Conditional posting decision update vs last-write-wins
Why it matters: concurrent review decisions are a real operational bug class.

Options:
- Plain `update({ where: { id } })`
  - Pros: simpler code
  - Cons: second reviewer can overwrite the first silently
- Conditional `updateMany({ where: { id, status: expectedCurrentStatus } })`
  - Pros: cheap optimistic concurrency, explicit conflict path
  - Cons: one extra conditional branch in service code
- Database locking
  - Pros: strict coordination
  - Cons: more complexity than this app needs

Choice: conditional update in `src/repositories/postingRepository.ts`

Why this choice won:
It solves the real race without hiding the logic inside a more complex locking scheme.

What junior/mid/senior engineers notice:
- Junior: stale reads are not theoretical.
- Mid: optimistic concurrency is often enough.
- Senior: conflict handling should be explicit and testable.

## PR Slices

### Slice 1 - Schema, seed data, and repository skeleton
- Purpose: Establish the domain model and transaction-ready data layer.
- Novel logic files:
  - `prisma/schema.prisma`
  - `prisma/seed.ts`
  - `src/repositories/prisma.ts`
  - `src/repositories/unitOfWork.ts`
  - `src/repositories/postingRepository.ts`
  - `src/repositories/moderationCaseRepository.ts`
  - `src/repositories/savedSearchRepository.ts`
  - `src/repositories/auditLogRepository.ts`
- Reviewer focus:
  - `prisma/schema.prisma` - verify relationships and indexes around `JobPosting`, `ModerationCase`, and `SavedSearch`
  - `src/repositories/postingRepository.ts` - verify queue query shape and conditional decision update
  - `src/repositories/savedSearchRepository.ts` - verify owner scoping on every query
- Strong reviewer catch: a follow-up read after an owner-scoped write must stay owner-scoped too

### Slice 2 - Auth, permissions, validation, and route plumbing
- Purpose: Make request boundaries explicit and reject invalid or unauthorized calls early.
- Novel logic files:
  - `src/lib/auth/session.ts`
  - `src/lib/auth/roles.ts`
  - `src/lib/auth/demoUsers.ts`
  - `src/lib/http/body.ts`
  - `src/lib/http/withApiHandler.ts`
  - `src/lib/validation/postingSchemas.ts`
  - `src/lib/validation/moderationSchemas.ts`
  - `src/lib/validation/savedSearchSchemas.ts`
  - `src/app/api/session/route.ts`
  - `src/app/api/postings/route.ts`
  - `src/app/api/postings/[postingId]/decision/route.ts`
  - `src/app/api/moderation/route.ts`
  - `src/app/api/moderation/[caseId]/route.ts`
  - `src/app/api/saved-searches/route.ts`
  - `src/app/api/saved-searches/[searchId]/route.ts`
- Reviewer focus:
  - `src/lib/auth/session.ts` - verify the cookie signature check near `requireSession()`
  - `src/lib/auth/roles.ts` - verify the permission matrix
  - `src/lib/http/body.ts` - verify invalid JSON becomes `INVALID_JSON` instead of a 500
- Strong reviewer catch: a demo auth flow is still an auth flow; client-provided headers are not acceptable.

### Slice 3 - Service workflows and audit writes
- Purpose: Centralize the business rules for posting, moderation, and saved-search operations.
- Novel logic files:
  - `src/services/serviceDeps.ts`
  - `src/services/postingService.ts`
  - `src/services/moderationService.ts`
  - `src/services/savedSearchService.ts`
- Reviewer focus:
  - `src/services/postingService.ts` - verify `assertPostingDecisionAllowed()` and the transaction path in `decidePosting()`
  - `src/services/moderationService.ts` - verify terminal case protection in `resolveModerationCase()`
  - `src/services/savedSearchService.ts` - verify `session.userId` is always the ownership source
- Strong reviewer catch: if audit writes happen outside the transaction, you can log actions that never actually committed.

### Slice 4 - Dashboard UI and query hooks
- Purpose: Build an operator-facing UI that uses the backend boundaries instead of bypassing them.
- Novel logic files:
  - `src/hooks/apiClient.ts`
  - `src/hooks/useAdminSession.ts`
  - `src/hooks/usePostings.ts`
  - `src/hooks/useModerationCases.ts`
  - `src/hooks/useSavedSearches.ts`
  - `src/components/dashboard/AdminDashboard.tsx`
  - `src/components/dashboard/PostingQueue.tsx`
  - `src/components/dashboard/ModerationPanel.tsx`
  - `src/components/dashboard/SavedSearchesPanel.tsx`
- Reviewer focus:
  - `src/components/dashboard/AdminDashboard.tsx` - verify the dashboard only renders protected panels when `session` exists
  - `src/hooks/useAdminSession.ts` - verify role switching invalidates or clears protected caches
  - `src/hooks/usePostings.ts` - verify posting decisions refresh moderation data too
- Strong reviewer catch: if sign-out does not clear query cache, the next user can see stale protected records.

### Slice 5 - Tests and learning docs
- Purpose: Lock in high-risk behaviors and document the codebase as a teaching artifact.
- Novel logic files:
  - `tests/unit/authPermission.test.ts`
  - `tests/unit/postingSchemas.test.ts`
  - `tests/unit/postingService.test.ts`
  - `tests/unit/savedSearchService.test.ts`
  - `docs/architecture/*`
  - `docs/learning/*`
- Reviewer focus:
  - `tests/unit/authPermission.test.ts` - verify the route-level permission failure path
  - `tests/unit/postingService.test.ts` - verify invalid transitions do not issue writes
  - `docs/architecture/request-lifecycle.md` - verify traces match real file/function names
- Strong reviewer catch: docs that are not anchored to concrete functions quickly become stale and stop teaching anything.

## Post-build review: journal claims versus shipped code

A later review re-checked this journal against the code. Intent is recorded above; what shipped is recorded here.

### Stage 5: "Ran prisma:generate, typecheck, test, build"
This cannot be confirmed from the repository. `node_modules` is not present in this checkout. A committed `tsconfig.tsbuildinfo` suggests `tsc` ran at some point, but that proves nothing about the tests or the build. The earlier review (`code-review-findings.md`) recorded those commands failing. Treat the suite as unverified until someone re-runs it.

### Decision: signed cookie demo auth
The choice holds on its own terms: the browser cannot edit identity. Three consequences were not recorded:
- `POST /api/session` issues any role to any caller (`src/app/api/session/route.ts:34-50`).
- An unset `AUTH_SESSION_SECRET` falls back to a literal in source (`src/lib/auth/session.ts:32`), so cookies become forgeable.
- There is no expiry or revocation on the server.

The "Senior" line, "smallest acceptable trust boundary for a demo", is fair only if the route never ships beyond local development.

### Decision: conditional posting update
Shipped as described (`src/repositories/postingRepository.ts:149-173`). The same reasoning was not applied to moderation cases. `resolveModerationCase` reads outside the transaction and updates unconditionally (`src/services/moderationService.ts:39-49`, `src/repositories/moderationCaseRepository.ts:126-127`).

### Slice reviewer focus, re-run

| Slice check | Holds? | Evidence |
| --- | --- | --- |
| Slice 1: owner scoping on every saved-search query | yes | `savedSearchRepository.ts:50`, `:59-62`, `:82-85`, `:97-100`, `:107-110` |
| Slice 1: follow-up read stays owner-scoped | yes (fixed) | `:96-101` |
| Slice 2: cookie signature check | yes | `session.ts:72-78` |
| Slice 2: invalid JSON becomes `INVALID_JSON` | yes | `src/lib/http/body.ts:17-24` |
| Slice 3: `assertPostingDecisionAllowed` plus the transaction | yes | `postingService.ts:98-104` |
| Slice 3: terminal case protection | sequentially yes; concurrently no | N3 |
| Slice 3: "audit writes outside the transaction" | none found | all six `runInTransaction` blocks write their audit on `repositories` |
| Slice 4: protected panels render only with a session | yes | `src/components/dashboard/AdminDashboard.tsx:99-107` |
| Slice 4: role switch clears or rekeys caches | yes | `useAdminSession.ts:38-43`, `:55-61`; role- and user-keyed queries |
| Slice 4: decisions refresh moderation data | yes | `src/hooks/usePostings.ts:49-53` |
| Slice 5: route-level permission failure | yes | `tests/unit/authPermission.test.ts:19-27` |

### Not mentioned anywhere in this journal
- There is no `EMPLOYER` role, no organization ownership, and no background or internal job route. The product brief's employer-isolation and digest concerns have no surface in this implementation.
- Every UI decision and resolution sends canned reason text (`PostingQueue.tsx:117`, `:130`, `:148`; `ModerationPanel.tsx:58`, `:73`). The validation that requires "meaningful" reasons is satisfied by constants.
