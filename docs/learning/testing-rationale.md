# Testing Rationale

These tests are intentionally small, but each one protects a production failure mode that would be expensive or embarrassing if it escaped.

## `tests/unit/authPermission.test.ts` - rejects an analyst attempting to approve a posting with 403

Why this matters:
This test exercises the protected route path, not just the role map. It proves that a signed analyst session can reach the endpoint but is still rejected by `requirePermission()` in `src/lib/auth/roles.ts`.

What production bug this catches:
A reporting-only role gaining write access to posting decisions because a route forgot to call the service, or a service forgot to enforce `posting.decide`.

What a fuller suite would add:
- A happy-path reviewer or admin approval test
- An unauthenticated request test that expects `401`
- Coverage across the moderation and saved-search write routes too

## `tests/unit/postingSchemas.test.ts` - rejects a rejection decision without a meaningful reason

Why this matters:
`src/lib/validation/postingSchemas.ts` is the first defense against low-quality operational writes. A rejection without a meaningful reason is structurally valid JSON but operationally poor data.

What production bug this catches:
Reviewers rejecting employer submissions with useless or empty reasons, leaving support or policy teams without context later.

What a fuller suite would add:
- Validation tests for `FLAG` payloads
- Malformed JSON tests against route handlers using `src/lib/http/body.ts`
- Posting creation payload edge cases like invalid salary ranges

## `tests/unit/postingService.test.ts` - rejects approving a posting that is already approved

Why this matters:
The important behavior is not just the thrown error. The test also verifies that no repository write and no audit write occur after the invalid transition is detected.

What production bug this catches:
Duplicate approval requests silently rewriting review history or creating misleading audit records.

What a fuller suite would add:
- A stale-review conflict test around the optimistic concurrency path in `src/repositories/postingRepository.ts`
- A flagging test that verifies moderation-case creation and audit logging inside one transaction

## `tests/unit/savedSearchService.test.ts` - only returns saved searches for the authenticated owner

Why this matters:
This protects the smallest real privacy boundary in the app. Saved searches are not platform-global admin data; they are user-owned operational shortcuts.

What production bug this catches:
One admin seeing or editing another admin's private saved filters because a repository query forgot the owner scope.

What a fuller suite would add:
- Route-level tests for update and delete ownership checks
- Database-backed integration tests that prove the Prisma `where: { ownerId }` filters are present
- Session-switch tests proving cached searches do not bleed across users in the UI

## What each test actually proves

### `tests/unit/authPermission.test.ts`
- **Path exercised:** the real route `POST` (`:2`), the real `requireSession` with a real HMAC, the real `postingDecisionSchema`, and the real `decidePosting`, which throws at `requirePermission` (`src/services/postingService.ts:96`) before the transaction opens. No database is touched.
- **Detail worth knowing:** it passes the full `Set-Cookie` string, `"name=value; Path=/; HttpOnly; ..."`, as the `cookie` header (`:11-14`). This works because `parseCookieHeader` skips `HttpOnly`, which has no `=`, and records `Path` and `SameSite` as harmless extra keys (`src/lib/auth/session.ts:51-58`). A scratch copy of this parsing, run with `node --test`, confirms the analyst role comes through.
- **Import cost:** importing the route pulls in `serviceDeps`, then `unitOfWork`, then `src/repositories/prisma.ts`, which runs `new PrismaClient()` at module load (`:22-26`). The test therefore needs a generated Prisma client even though it never queries. In a fresh checkout without `npm run prisma:generate`, expect this test file to fail at import.
- **Not covered:** 401 (no cookie or a bad signature), the open `POST /api/session` (finding N1), and that 403 comes *after* 400 for an invalid body (see `auth-and-permissions.md`).

### `tests/unit/postingSchemas.test.ts`
- **Asserts:** `{ action: "REJECT", reason: "bad" }` throws (`:7`). The failure is the 10-character minimum (`postingSchemas.ts:56`).
- **Not covered:** `FLAG` without notes, `APPROVE` with extra keys (stripped, not rejected), the salary refine (`:44-47`), and the seeded-UUID question (N6 in `code-review-findings.md`).

### `tests/unit/postingService.test.ts`
- **Asserts:** approving an `APPROVED` posting throws `InvalidStateTransitionError`, and neither `updatePostingDecision` nor `createAuditLog` is called (`:18-23`). This is the strongest assertion in the suite, because it checks for the absence of side effects.
- **Not covered:** the conflict path (`updatePostingDecision` returning `null`, which leads to 409 at `postingService.ts:118-122`), the `FLAG` path creating a case, and rollback. The fake `runInTransaction` (`tests/unit/fakeServiceDeps.ts:54`) cannot roll back.

### `tests/unit/savedSearchService.test.ts`
- **Asserts:** `listSavedSearches` returns only the session owner's rows.
- **Caveat:** the fake `listForOwner` performs the filtering itself (`:33`). The test proves the service passes `session.userId` to the repository. It does not prove the repository's `where: { ownerId }` (`src/repositories/savedSearchRepository.ts:50`). That is the right split for a unit test, but the test name overstates it.

## Untested surfaces, ranked by risk

1. `POST /api/session` and the fallback secret (N1, N2).
2. The `resolveModerationCase` race (N3), along with the whole moderation service, which has zero tests.
3. The conflict branch of `decidePosting`.
4. Ownership on update and delete (`updateOwned` and `deleteOwned` returning null or false, which leads to 404).
5. Rollback. Unit fakes cannot observe it. It needs a database-backed test.

## Checks run for this documentation revision

The Vitest suite was **not** run. `node_modules` is absent, and installing was out of scope. The Stage 5 claim in `build-journal.md` that typecheck, test, and build were run cannot be confirmed from this checkout.

Instead, pure logic was copied verbatim (types stripped) into a scratch `.mjs` file and run with `node --test` on Node 22. Nothing was installed. **8 tests, 8 passed:**

| Check | Source | Result |
| --- | --- | --- |
| signed cookie round trip; tampered role gives `null` | `session.ts:31-119` | pass |
| fallback secret lets a second party mint an `ADMIN` cookie for any id | `session.ts:32` | pass (N2 confirmed) |
| an old cookie value still verifies; nothing checks time | `session.ts:62-94` | pass (N2 confirmed) |
| `Set-Cookie` string parsed as a `Cookie` header | `session.ts:46-60` | pass |
| decision matrix has 5 legal pairs out of 18; message format | `postingService.ts:28-42` | pass |
| `searchParamsToObject` drops empty values; last duplicate wins | `query.ts:1-10` | pass |
| conditional update: concurrent decisions give one success and one 409 | model of `postingRepository.ts:149-165` | pass |
| case resolution: concurrent Resolve and Dismiss both succeed | model of `moderationService.ts:39-70` + `moderationCaseRepository.ts:126-127` | pass (N3 confirmed) |

The two concurrency checks are models of the control flow with an in-memory row and yielding awaits. They are not Postgres runs. They show the logical outcome, and real row-locking behaviour should be confirmed against a database.

## Test-writing ladder

1. **Goal:** cover 401. **Check:** call the decision `POST` with no cookie. Expect status 401 and `body.error.code === "UNAUTHORIZED"`.
2. **Goal:** cover the conflict path. **Check:** a fake `findPostingById` returns `PENDING_REVIEW` and `updatePostingDecision` returns `null`. Expect `InvalidStateTransitionError`, and expect `createAuditLog` not to be called.
3. **Goal:** pin the moderation terminal guard. **Check:** a fake `findCaseById` returns `RESOLVED`. Expect 409, and expect `runInTransaction` not to be called.
4. **Goal:** prove N3 is fixed. **Check:** after moving the guard read into the transaction and making `resolveCase` conditional, the scratch race model should yield one success and one 409.
5. **Goal:** forbid the fallback secret in production. **Check:** with `NODE_ENV=production` and no `AUTH_SESSION_SECRET`, importing `session.ts` should throw. Write the test first, then the guard.
