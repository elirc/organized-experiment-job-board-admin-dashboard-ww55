# Auth And Permissions

## Session Flow

- Session cookies are created in `src/app/api/session/route.ts` inside the `POST` handler.
- The role selected by the browser is not trusted directly. `src/app/api/session/route.ts` maps the requested demo role through `getDemoSessionForRole()` from `src/lib/auth/demoUsers.ts`.
- The signed cookie is generated in `src/lib/auth/session.ts` by `createSessionCookieHeader()` near the middle of the file.
- Every protected route calls `requireSession()` from `src/lib/auth/session.ts` near the bottom of the file before it reaches service code.
- `requireSession()` reads the `job_board_admin_session` cookie, verifies the HMAC signature, and returns an `AuthSession`. If verification fails, it throws `UnauthorizedError`.

## Role Checks

- Permission definitions live in `src/lib/auth/roles.ts` in the `rolePermissions` map near the top of the file.
- Authorization is enforced by `requirePermission()` in `src/lib/auth/roles.ts` near the bottom of the file.
- Service files call `requirePermission()` before running business logic:
  - `src/services/postingService.ts` checks `posting.read`, `posting.create`, and `posting.decide`
  - `src/services/moderationService.ts` checks `moderation.read` and `moderation.resolve`
  - `src/services/savedSearchService.ts` checks `savedSearch.readOwn` and `savedSearch.writeOwn`

## Role Matrix

- `ADMIN`
  - Can read, create, approve/reject/flag postings
  - Can read and resolve moderation cases
  - Can read/write own saved searches
  - Can read audit data in the permission model, though no audit endpoint is exposed yet

- `REVIEWER`
  - Can read and create postings
  - Can decide postings
  - Can read moderation cases
  - Can read/write own saved searches

- `MODERATOR`
  - Can read postings
  - Can read and resolve moderation cases
  - Can read/write own saved searches

- `ANALYST`
  - Can read postings
  - Can read moderation cases
  - Can read/write own saved searches
  - Cannot decide postings or resolve moderation cases

## Where Rejection Happens

- Missing or invalid cookie:
  - `src/lib/auth/session.ts` - `requireSession()` throws `UnauthorizedError`
- Wrong role:
  - `src/lib/auth/roles.ts` - `requirePermission()` throws `ForbiddenError`
- Example protected route:
  - `src/app/api/postings/[postingId]/decision/route.ts` calls `requireSession()`, then `src/services/postingService.ts` calls `requirePermission()`

## Data Ownership Boundaries

- Saved-search ownership is enforced in two places:
  - `src/services/savedSearchService.ts` always passes `session.userId` to the repository
  - `src/repositories/savedSearchRepository.ts` scopes `listForOwner()`, `findOwnedById()`, `updateOwned()`, and `deleteOwned()` by `ownerId`
- Posting and moderation data are platform-wide admin data in this project, so they use RBAC rather than owner scoping.

## Multi-Tenancy Status

Multi-tenancy is not implemented. This is a single-platform admin dashboard, not an org-isolated SaaS surface.

To add multi-tenancy later without rewriting the architecture:

1. Add `tenantId` to tenant-owned models in `prisma/schema.prisma`, especially `Company`, `JobPosting`, `ModerationCase`, `SavedSearch`, and `AuditLog`.
2. Extend `AuthSession` in `src/types/domain.ts` and `src/lib/auth/session.ts` to carry `tenantId`.
3. Update repository methods like `src/repositories/postingRepository.ts` and `src/repositories/moderationCaseRepository.ts` so every tenant-owned query includes `tenantId` in `where`.
4. Keep platform permissions in `src/lib/auth/roles.ts`, then add tenant-aware guards either alongside `requirePermission()` or one layer above repository calls.

The current service and repository split is designed so that tenant scoping can be added centrally in repositories rather than being hunted across React components.
