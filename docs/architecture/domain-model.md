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
- `AuditLog` is append-only operational history written at sensitive workflow points.
