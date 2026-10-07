# Domain Model

```mermaid
erDiagram
  User ||--o{ JobPosting : submittedBy
  User ||--o{ JobPosting : reviewedBy
  Company ||--o{ JobPosting : owns
  JobPosting ||--o{ ModerationCase : generates
  User ||--o{ ModerationCase : openedBy
  User ||--o{ ModerationCase : assignedTo
  User ||--o{ ModerationCase : resolvedBy
  User ||--o{ SavedSearch : owns
  User ||--o{ AuditLog : actor

  User {
    string id PK
    string email
    string role
  }

  Company {
    string id PK
    string name
    int riskScore
  }

  JobPosting {
    string id PK
    string companyId FK
    string submittedById FK
    string reviewedById FK
    string status
  }

  ModerationCase {
    string id PK
    string postingId FK
    string openedById FK
    string resolvedById FK
    string status
    string reason
  }

  SavedSearch {
    string id PK
    string ownerId FK
    json filters
  }

  AuditLog {
    string id PK
    string actorId FK
    string action
    string entityType
    string entityId
  }
```

## Entities

### User
- Schema/model file: `prisma/schema.prisma` - `model User`
- Primary business-logic owner: `src/lib/auth/session.ts` for identity verification and `src/lib/auth/roles.ts` for authorization
- Related flows:
  - `src/app/api/session/route.ts` issues a signed session for a seeded demo user
  - `src/services/postingService.ts` uses `session.userId` as the reviewer actor

### Company
- Schema/model file: `prisma/schema.prisma` - `model Company`
- Primary business-logic owner: `src/repositories/postingRepository.ts`
- Why: company data is read as part of posting queue queries and risk context, not through its own service yet

### JobPosting
- Schema/model file: `prisma/schema.prisma` - `model JobPosting`
- Primary business-logic owner: `src/services/postingService.ts`
- Key functions:
  - `listPostingQueue()`
  - `createPosting()`
  - `decidePosting()`

### ModerationCase
- Schema/model file: `prisma/schema.prisma` - `model ModerationCase`
- Primary business-logic owner: `src/services/moderationService.ts`
- Key functions:
  - `listModerationCases()`
  - `resolveModerationCase()`

### SavedSearch
- Schema/model file: `prisma/schema.prisma` - `model SavedSearch`
- Primary business-logic owner: `src/services/savedSearchService.ts`
- Key functions:
  - `listSavedSearches()`
  - `createSavedSearch()`
  - `updateSavedSearch()`
  - `deleteSavedSearch()`

### AuditLog
- Schema/model file: `prisma/schema.prisma` - `model AuditLog`
- Primary business-logic owner: cross-cutting writes from `src/services/postingService.ts`, `src/services/moderationService.ts`, and `src/services/savedSearchService.ts`
- Query/write adapter: `src/repositories/auditLogRepository.ts`

## Relationship Notes

- `JobPosting` is the main workflow entity. Approval and flagging happen in `src/services/postingService.ts`.
- `ModerationCase` is created only when a posting is flagged inside `src/services/postingService.ts`, then resolved in `src/services/moderationService.ts`.
- `SavedSearch` is private to one admin user. Owner scoping is enforced in `src/services/savedSearchService.ts` and `src/repositories/savedSearchRepository.ts`.
- `AuditLog` is append-only operational history written at sensitive workflow points. "Append-only" is a convention: no code path updates or deletes audit rows, but no database constraint prevents it either.

## Schema anchors (`prisma/schema.prisma`)

| Model | Lines | Notes |
| --- | --- | --- |
| `UserRole` enum | 10-15 | `ADMIN`, `REVIEWER`, `MODERATOR`, `ANALYST`; no employer role |
| `JobPostingStatus` enum | 17-24 | six values; default `PENDING_REVIEW` (`:86`) |
| `ModerationCaseStatus` enum | 42-47 | `OPEN`, `IN_REVIEW`, `RESOLVED`, `DISMISSED` |
| `User` | 49-63 | `id @default(uuid())`; `email @unique` |
| `Company` | 65-75 | `riskScore Int @default(0)`; shown in the queue (`src/components/dashboard/PostingQueue.tsx:107`) but never used in a rule |
| `JobPosting` | 77-102 | `decisionReason` holds approve/reject reasons **and** flag notes (`src/services/postingService.ts:107`) |
| `ModerationCase` | 104-124 | `assignedToId` nullable and never written |
| `SavedSearch` | 126-136 | `filters Json`; index `[ownerId, updatedAt]` matches `listForOwner`'s `orderBy updatedAt desc` |
| `AuditLog` | 138-150 | `action String` (not an enum); `actorId` required |

No relation declares `onDelete`, so Prisma's defaults apply to the required relations. A `User` who has submitted postings, opened cases, owns saved searches, or has audit rows cannot be deleted until those rows are removed.

`AuditLog.action` is a free string in the database. The TypeScript union in `src/repositories/auditLogRepository.ts:19-28` constrains application writes only. The seed writes `"SEED_DATA_REFRESHED"` (`prisma/seed.ts:140`), which is not in that union. Any reporting query must expect values outside it.

## Posting state machine as implemented

`allowedDecisionActionsByStatus` (`src/services/postingService.ts:28-35`) is the only status writer for existing postings. `createPosting` writes `PENDING_REVIEW` (`src/repositories/postingRepository.ts:140`).

| From | `APPROVE` | `REJECT` | `FLAG` |
| --- | --- | --- | --- |
| `DRAFT` | 409 | 409 | 409 |
| `PENDING_REVIEW` | `APPROVED` | `REJECTED` | `FLAGGED` + new case |
| `FLAGGED` | `APPROVED` | `REJECTED` | 409 |
| `APPROVED`, `REJECTED`, `ARCHIVED` | 409 | 409 | 409 |

A scratch copy of the matrix, run with `node --test`, counts exactly 5 legal pairs out of 18. It also confirms the message format `Cannot flag a posting while it is FLAGGED` (`:40`).

Every decision runs in one transaction (`:98-147`):

1. re-read the posting inside the transaction (`:99`);
2. check the matrix (`:104`);
3. run a conditional `updateMany` on `{ id, status: expected }` (`postingRepository.ts:150-161`), which yields `null` if another writer got there first (`:163-165`); the service maps that to 409 (`postingService.ts:118-122`);
4. for `FLAG`, create the case (`:124-132`);
5. write the audit row with `fromStatus`, `toStatus`, and `moderationCaseId` (`:134-144`).

If step 4 or step 5 throws, Prisma rolls back step 3. The posting cannot end up `FLAGGED` without its case and audit row. This is the transactional audit-logging claim, and it holds for this path.

`DRAFT` and `ARCHIVED` exist in the enum and the UI colour map (`PostingQueue.tsx:39`, `:44`), but no code path enters them.

## Moderation case state machine as implemented

| From | `RESOLVED` | `DISMISSED` |
| --- | --- | --- |
| `OPEN` | allowed | allowed |
| `IN_REVIEW` (never written) | allowed | allowed |
| `RESOLVED`, `DISMISSED` | 409 | 409 |

The guard (`src/services/moderationService.ts:45-47`) runs **before** the transaction starts (`:49`), and the write is unconditional (`src/repositories/moderationCaseRepository.ts:126-127`). This is the stale-read race the posting path avoids (finding N3 in `docs/learning/code-review-findings.md`).

### Cross-entity invariants (none enforced)

- A `FLAGGED` posting can be approved while its case is still `OPEN`.
- Resolving or dismissing a case does not touch the posting.
- One posting can accumulate several cases only by cycling through `PENDING_REVIEW`, and nothing ever moves a posting back to `PENDING_REVIEW`. In practice, the app creates at most one case per posting. Seeded data can differ.

## Is the unit of work real?

Yes, with one gap.

- `withRepositoryTransaction()` (`src/repositories/unitOfWork.ts:35-38`) calls `prisma.$transaction(async (tx) => callback(createRepositorySet(tx)))`. Every repository factory accepts a `DbClient` (`src/repositories/dbClient.ts:4`), so the callback's repositories all use the same transaction client.
- `defaultServiceDeps` (`src/services/serviceDeps.ts:22-25`) injects it as `runInTransaction`.
- Transactional paths: `createPosting` (`postingService.ts:72-87`), `decidePosting` (`:98-147`), `resolveModerationCase`'s write (`moderationService.ts:49-70`), and the saved-search create, update, and delete (`savedSearchService.ts:38`, `:61`, `:86`).
- Non-transactional by design: the list reads, and the **guard read** in `resolveModerationCase` (`moderationService.ts:39`), which uses `deps.moderationCaseRepository` (the default, non-transaction set). That gap is the cause of N3.
- In tests, `createFakeServiceDeps()` makes `runInTransaction` just call the callback with the same fakes (`tests/unit/fakeServiceDeps.ts:54`). Unit tests therefore cannot observe rollback. They prove ordering and call counts, not atomicity.

## JSON columns

`SavedSearch.filters` is validated on write by `savedSearchFiltersSchema` (`src/lib/validation/savedSearchSchemas.ts:18-25`). It is **cast, not re-validated**, on read (`src/repositories/savedSearchRepository.ts:38-43`). Rows written before a schema change, or by the seed, flow back to the UI as typed `SavedSearchFilters` without a check. The UI then spreads them into posting filters (`src/components/dashboard/AdminDashboard.tsx:37-40`), where the posting list schema validates them again. A stale enum value surfaces there as a 400 on the queue request, not as an error on the saved search.

## Check ladder

1. **Goal:** count the legal decision pairs. **Check (run):** 5. Pass.
2. **Goal:** find the status writer for cases. **Check (reading):** `moderationCaseRepository.ts:125-138`. Confirm that its `where` has no status predicate.
3. **Goal:** prove the flag path is atomic. **Check (reading):** steps 3-5 above all use `repositories.*` from the transaction callback, and none use `deps.*`.
4. **Goal:** list enum values with no writer. **Check (reading):** `DRAFT`, `ARCHIVED`, and `IN_REVIEW`.
