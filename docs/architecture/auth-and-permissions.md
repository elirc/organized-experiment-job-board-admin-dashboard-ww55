# Auth And Permissions

## Session Flow

- Session cookies are created in `src/app/api/session/route.ts` inside the `POST` handler.
- The role selected by the browser is not trusted directly. `src/app/api/session/route.ts` maps the requested demo role through `getDemoSessionForRole()` from `src/lib/auth/demoUsers.ts`. **Correction:** the browser cannot choose the payload, but it can choose any role. The route is unauthenticated and checks no credential (`route.ts:34-50`), so any caller can obtain an `ADMIN` cookie. This is a demo sign-in, not authentication. See "Session security, verified" below.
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

## Session security, verified

### Cookie format (`src/lib/auth/session.ts`)

| Piece | Lines | Behavior |
| --- | --- | --- |
| Name | `:31` | `job_board_admin_session` |
| Secret | `:32` | `AUTH_SESSION_SECRET`, else the literal `"local-demo-session-secret"` |
| Payload | `:96-106` | base64url JSON of `{ userId, role, email }`, then `.`, then HMAC-SHA256 base64url |
| Header | `:108-119` | `Path=/; HttpOnly; SameSite=Lax; Secure` (production only); `Max-Age=28800` |
| Verify | `:62-94` | split on `.`, recompute HMAC, length check plus `timingSafeEqual` (`:76`), JSON parse, `isUserRole` (`src/types/domain.ts:132-134`) |
| Parse | `:46-60` | hand-rolled `Cookie` header split; keeps everything after the first `=` |
| Gate | `:143-152` | `requireSession()` throws `UnauthorizedError` (401) on a null session |

What this design gets right: identity cannot be edited client-side. The signature comparison is constant-time, and it guards the length first, because `timingSafeEqual` throws on unequal lengths. A malformed payload returns `null` instead of throwing.

What it does not do:

1. **No credential.** `POST /api/session` turns `{ role }` into a cookie for the fixed demo identity (`src/lib/auth/demoUsers.ts:18-39`). The demo user ids match the seed (`prisma/seed.ts:21-24`), as the note at `demoUsers.ts:43` says.
2. **Public fallback secret.** With `AUTH_SESSION_SECRET` unset, anyone who has read `session.ts:32` can sign any payload, including a `userId` that does not exist.
3. **No server-side expiry or revocation.** The payload has no timestamp, and verification never consults the clock or the database. `Max-Age` is advice to the browser. Sign-out (`route.ts:52-64`) clears the browser's copy only. A copied cookie value works forever, or until the secret rotates.
4. **The role is frozen in the cookie.** Permissions come from `session.role` (`src/lib/auth/roles.ts:34-36`), not from the `User` row. Changing a user's role in the database does not affect existing cookies.

Items 2 and 3 were confirmed by running scratch copies of `session.ts:31-119` with `node --test` (see `docs/learning/testing-rationale.md`).

### What happens when the userId is not in the database

`AuditLog.actorId` is a required foreign key to `User` (`prisma/schema.prisma:140`, `:146`). A forged cookie for an unknown `userId` passes `requireSession()` and `requirePermission()`. It then fails at the first audit insert inside the transaction. Prisma raises a foreign-key error, the transaction rolls back, and `errorToResponse()` logs it and returns 500 (`src/lib/http/errors.ts:83-93`). Reads have no audit insert, so they succeed. A forged unknown id can therefore read every posting and case, but its writes all fail.

## Where permission checks live (verified)

Routes call only `requireSession()`. Every permission check is inside a service:

| Service function | Permission | File:line |
| --- | --- | --- |
| `listPostingQueue` | `posting.read` | `src/services/postingService.ts:61` |
| `createPosting` | `posting.create` | `:70` |
| `decidePosting` | `posting.decide` | `:96` |
| `listModerationCases` | `moderation.read` | `src/services/moderationService.ts:27` |
| `resolveModerationCase` | `moderation.resolve` | `:37` |
| `listSavedSearches` | `savedSearch.readOwn` | `src/services/savedSearchService.ts:25` |
| `create`/`update`/`deleteSavedSearch` | `savedSearch.writeOwn` | `:36`, `:59`, `:84` |

Placing the checks in services means a future non-HTTP caller also gets them. The cost is ordering. The route parses and validates the body before the service checks the permission, so an `ANALYST` sending an invalid body gets a 400, not a 403. The 403 appears only once the body is valid. `tests/unit/authPermission.test.ts` sends a valid body for exactly this reason.

## Employer isolation and internal routes: not applicable here

This implementation has no `EMPLOYER` role (`prisma/schema.prisma:10-15`) and no organization ownership on postings. A posting's owner is a `Company` chosen by `companyId` in the request body (`src/lib/validation/postingSchemas.ts:36`), and any `ADMIN` or `REVIEWER` can create one for any company. The question "can an employer see another employer's postings" therefore has no surface in this codebase.

There is also no `/api/internal/...` route and no background job. The sibling repository `organized-experiment-job-board-admin-dashboard` models employers, organization-scoped postings, and a token-protected internal digest route, and it makes a useful contrast.

## Saved-search ownership, verified

| Operation | Service | Repository predicate |
| --- | --- | --- |
| list | `savedSearchService.ts:28` | `where: { ownerId }` (`savedSearchRepository.ts:49-52`) |
| create | `:39` | `ownerId` from the session (`:68-75`) |
| update | `:62` | `updateMany { id, ownerId }` (`:81-90`), then `findFirstOrThrow { id, ownerId }` (`:96-101`) |
| delete | `:87` | `deleteMany { id, ownerId }` (`:106-111`); `count === 1` (`:113`) |

The request schemas have no `ownerId` field (`savedSearchSchemas.ts:18-34`), so the owner cannot be injected. Another user's search id returns 404, not 403. The update and delete calls run inside `runInTransaction`, together with their audit write.

## Check ladder

1. **Goal:** prove a tampered cookie fails. **Check (run):** a scratch copy re-signs nothing and swaps the payload role to `ADMIN`. Result: `null`, pass.
2. **Goal:** prove the fallback secret is a forgery key. **Check (run):** two instances sharing `"local-demo-session-secret"` interoperate. Result: an `ADMIN` session for an arbitrary id, pass (the vulnerability is confirmed).
3. **Goal:** decide whether a role demotion takes effect. **Check (reading):** `roles.ts:34-36` reads `session.role`, and the cookie carries the role. Answer: not until the user gets a new cookie.
4. **Goal:** decide which status an analyst gets for `POST /decision` with body `{}`. **Check (reading):** the route parses before the service (`src/app/api/postings/[postingId]/decision/route.ts:32` before `:36`). Answer: 400.
5. **Goal (stretch):** add `exp`. **Check:** extend the payload with `exp: Date.now() + 8h`. Reject in `parseVerifiedSession` when `Date.now() > exp`. Write a `node --test` case with a mocked clock.
