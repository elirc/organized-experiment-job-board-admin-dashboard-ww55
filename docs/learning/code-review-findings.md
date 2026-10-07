# Code Review Findings

> **Status note (re-verification pass).** The review below was written against an earlier state of the code. Most of its findings have since been fixed, and its file:line references no longer match. Read the "Re-verification against the current code" section at the end before you act on any finding. The original text is kept as a record of what the review saw.

Review date: 2026-04-20

Scope reviewed: `src/**`, `prisma/**`, `tests/**`, root config, and current `package.json` / `package-lock.json` state.

Verification attempted:
- `npm run typecheck` failed because `tsc` is not installed: `'tsc' is not recognized as an internal or external command`.
- `npm test` failed because `vitest` is not installed: `'vitest' is not recognized as an internal or external command`.

## Findings

### Critical - Auth can be forged from the browser

Where:
- `src/lib/auth/session.ts:20` reads `x-user-id` directly from the request.
- `src/lib/auth/session.ts:21` reads `x-user-role` directly from the request.
- `src/hooks/apiClient.ts:42` and `src/hooks/apiClient.ts:43` send those headers from the browser.

Why this matters:
Any client that can call the API can set `x-user-role: ADMIN` and bypass the intended RBAC model. The permission matrix in `src/lib/auth/roles.ts:18` is clean, but it is only as trustworthy as the session source.

Suggestion:
Replace header-derived identity with a server-verified session boundary. For example, use signed cookies/JWTs validated in `src/lib/auth/session.ts`, then load the user role from the database or a trusted auth provider. Keep `requirePermission()` in `src/lib/auth/roles.ts:38`, but never accept the role from client-controlled headers.

### High - The project cannot currently run typecheck or tests

Where:
- `package.json:9` defines `typecheck` as `tsc --noEmit`.
- `package.json:10` defines `test` as `vitest run`.
- `package.json:19` has runtime dependencies but no `devDependencies`.

Why this matters:
The codebase includes TypeScript, Vitest tests, Tailwind config, Prisma scripts, and `tsx` seed execution, but the tools are not installed. This blocks reliable review and makes CI impossible in its current state.

Suggestion:
Install and commit dev dependencies: `typescript`, `vitest`, `tsx`, `prisma`, `tailwindcss`, `postcss`, `autoprefixer`, `@types/node`, `@types/react`, and `@types/react-dom`. Then rerun `npm run typecheck` and `npm test`.

### High - Required architecture and learning docs are missing

Where:
- `docs/architecture/` exists but contains no required files.
- `docs/learning/` exists but only this review file exists after review.

Why this matters:
The original project requirements call for code-anchored architecture and learning docs. Those docs are part of the deliverable, not optional commentary. Without them, the project does not satisfy the teaching requirement.

Suggestion:
Add the required files: `docs/architecture/README.md`, `domain-model.md`, `auth-and-permissions.md`, `request-lifecycle.md`, plus the required `docs/learning/*.md` files. Anchor every claim to actual files such as `src/services/postingService.ts`, `src/repositories/postingRepository.ts`, and `src/app/api/postings/route.ts`.

### High - Posting decisions have a race condition

Where:
- `src/services/postingService.ts:98` reads the current posting before the transaction.
- `src/services/postingService.ts:103` validates the transition before the transaction.
- `src/services/postingService.ts:105` starts the transaction after the state check.
- `src/repositories/postingRepository.ts:148` updates by `id` only, without checking the previous status.

Why this matters:
Two reviewers can approve/reject/flag the same posting at the same time. Both requests can read `PENDING_REVIEW`, both can pass `assertPostingDecisionAllowed()`, and the later write can overwrite the earlier decision while creating misleading audit logs.

Suggestion:
Move the read and transition check inside the transaction, then make the update conditional on both `id` and the expected current `status`. Another good option is an optimistic-lock field such as `version` or a `reviewedAt: null` predicate for first-decision workflows.

### Medium - Malformed JSON request bodies return 500 instead of 400

Where:
- `src/app/api/postings/route.ts:35`
- `src/app/api/postings/[postingId]/decision/route.ts:31`
- `src/app/api/moderation/[caseId]/route.ts:31`
- `src/app/api/saved-searches/route.ts:33`
- `src/app/api/saved-searches/[searchId]/route.ts:31`
- `src/lib/http/errors.ts:80` maps unknown errors to 500.

Why this matters:
`request.json()` throws a `SyntaxError` for invalid JSON before Zod runs. The current `withApiHandler()` catches it as an unknown error and returns a generic 500, which misclassifies a client input problem as a server failure.

Suggestion:
Add a shared `parseJsonBody()` helper under `src/lib/http/` that catches JSON parse failures and throws an `AppError` with status 400. Use that helper before every Zod `.parse()`.

### Medium - Reviewer decision reasons are hardcoded in the UI

Where:
- `src/components/dashboard/PostingQueue.tsx:115` hardcodes the approval reason.
- `src/components/dashboard/PostingQueue.tsx:129` hardcodes the rejection reason.
- `src/components/dashboard/PostingQueue.tsx:147` hardcodes the flag notes.

Why this matters:
The backend correctly requires meaningful rejection and flag notes in `src/lib/validation/postingSchemas.ts`, but the UI bypasses reviewer intent by sending canned explanations. That weakens audit quality and employer support workflows.

Suggestion:
Add a small decision form or modal that collects a reviewer-entered reason for rejection and flagging. Keep approval optional, but still allow an optional note.

### Medium - Saved-search update re-reads by id only after an owner-scoped write

Where:
- `src/repositories/savedSearchRepository.ts:81` performs an owner-scoped `updateMany`.
- `src/repositories/savedSearchRepository.ts:96` re-reads with `findUniqueOrThrow({ where: { id: searchId } })`.

Why this matters:
The current code is mostly safe because `updateMany` returns zero if the owner does not match. Still, re-reading by id only weakens the local pattern and makes future changes, such as ownership transfer, soft deletion, or tenant scoping, easier to get wrong.

Suggestion:
Use `findFirst({ where: { id: searchId, ownerId } })` after the update, or wrap the update and scoped read in one repository helper that never drops the ownership predicate.

### Low - Seed error handling disconnects twice on failure

Where:
- `prisma/seed.ts:149` disconnects in `finally`.
- `prisma/seed.ts:154` disconnects again in `catch`.

Why this matters:
Double disconnect is usually harmless, but it makes error flow harder to reason about and can hide the original failure if cleanup ever throws.

Suggestion:
Use `main().catch(...).finally(...)`, and keep exactly one `$disconnect()` call in `finally`.

## Strengths

- The service/repository split is clear: `src/services/postingService.ts` owns workflow rules, while `src/repositories/postingRepository.ts` owns Prisma query shapes.
- RBAC rules are centralized in `src/lib/auth/roles.ts`, which is the right direction once the session source is hardened.
- Zod schemas in `src/lib/validation/*.ts` are explicit and close to the API boundary.
- Saved searches are designed around owner scoping in `src/services/savedSearchService.ts:28` and `src/repositories/savedSearchRepository.ts:47`.
- Tests are aimed at valuable risks: protected write access, bad validation input, invalid state transitions, and owner-scoped data isolation.

## Suggested Next Pass

1. Fix package/dev dependency state and rerun typecheck/tests.
2. Replace header-based auth with a trusted server session.
3. Make posting decisions status-conditional inside the transaction.
4. Add malformed JSON handling.
5. Complete the required architecture and learning docs.
6. Improve decision UI so reviewers provide real rejection and flagging context.

---

## Re-verification against the current code

Each original finding was re-checked by reading the files cited below. Line numbers in this section refer to the current tree.

| # | Original finding | Status now | Evidence |
| --- | --- | --- | --- |
| 1 | Auth forged from `x-user-id` / `x-user-role` headers | **Fixed as stated, replaced by a different weakness** | `src/lib/auth/session.ts` no longer reads those headers. It verifies an HMAC-SHA256-signed cookie with `timingSafeEqual` (`:62-94`), and `src/hooks/apiClient.ts:40-57` sends no identity headers. See new findings N1 and N2. |
| 2 | Typecheck and tests cannot run; no `devDependencies` | **Manifest fixed; still not runnable in this checkout** | `package.json` now lists `typescript`, `vitest`, `prisma`, `tsx`, and the rest under `devDependencies`. `node_modules` is absent in this checkout, so `npm test` and `npm run typecheck` were not run for this pass. |
| 3 | Architecture and learning docs missing | **Fixed** | All eleven docs under `docs/` exist. |
| 4 | Posting decisions race (read before transaction, update by id only) | **Fixed** | The read happens inside the transaction (`src/services/postingService.ts:98-104`). The write is conditional on the expected status, via `updateMany({ where: { id, status: expectedCurrentStatus } })` (`src/repositories/postingRepository.ts:149-161`). `count === 0` becomes a 409 (`postingService.ts:118-122`). |
| 5 | Malformed JSON returns 500 | **Fixed** | `readJsonBody()` maps parse failures to `AppError(400, "INVALID_JSON")` (`src/lib/http/body.ts:17-24`), and every mutating route uses it. |
| 6 | Hard-coded decision reasons in the UI | **Still true** | `src/components/dashboard/PostingQueue.tsx:117` (approve), `:130` (reject), `:147-148` (flag reason fixed to `SCAM_RISK`, canned notes). The same pattern appears in `src/components/dashboard/ModerationPanel.tsx:58` and `:73` (resolution notes). |
| 7 | Saved-search update re-reads by id only | **Fixed** | The re-read is `findFirstOrThrow({ where: { id: searchId, ownerId } })` (`src/repositories/savedSearchRepository.ts:96-101`). |
| 8 | Seed disconnects twice | **Fixed, with a new nit** | Only one `$disconnect()` remains, in `.finally()` (`prisma/seed.ts:153-155`). However, `.catch()` calls `process.exit(1)` (`:151`), which ends the process before `.finally()` runs, so the disconnect never happens on failure. That is harmless for a seed script. |

The "Strengths" references still hold: `savedSearchService.ts:28` passes `session.userId`, `savedSearchRepository.ts:47` is `listForOwner`, and `roles.ts:18` and `:38` are the matrix and guard.

## New findings from the re-verification

### N1 (Critical outside a local demo): anyone can become ADMIN through `POST /api/session`

- **Where:** `src/app/api/session/route.ts:34-50`. The handler parses `{ role }` (`:23-25`, `:35`), looks up a hard-coded identity (`src/lib/auth/demoUsers.ts:18-39`, `:44-46`), and returns a signed cookie for it. No credential is checked, and the route is unauthenticated.
- **Why it matters:** the signed cookie (finding 1's fix) stops clients from *editing* their identity, but any client can still *request* any identity. `curl -X POST /api/session -d '{"role":"ADMIN"}'` yields a valid admin cookie. The existing docs describe this as "the role selected by the browser is not trusted directly". That is true about the payload and misleading about the outcome.
- **Suggestion:** gate the route behind `NODE_ENV !== "production"`, or replace it with a real sign-in. Document it as demo-only wherever sessions are explained.

### N2 (High if deployed): the HMAC secret has a public fallback, and cookies never expire server-side

- **Where:** `src/lib/auth/session.ts:32`: `process.env.AUTH_SESSION_SECRET ?? "local-demo-session-secret"`.
- **Why it matters:** if the env var is unset, the signing key is a string in the public source. Anyone can mint a cookie for any `userId` and role without calling `/api/session`. The payload holds only `userId`, `role`, and `email` (`:97-103`). `parseVerifiedSession()` (`:62-94`) checks neither time nor the database. `Max-Age=28800` (`:115`) instructs the browser and is not enforced by the server, so a captured cookie stays valid forever. `DELETE /api/session` only asks the browser to drop it (`route.ts:52-64`). There is no revocation.
- **Verified by a run:** a scratch copy of `session.ts`'s sign and verify functions, run under `node --test`, confirmed three things. A cookie signed with the fallback string by an "attacker" instance verifies on a "server" instance as `{ userId: "any-id-at-all", role: "ADMIN" }`. A re-signed old value still verifies. A tampered role with the original signature is rejected.
- **Suggestion:** fail startup when the secret is missing in production. Add `iat` and `exp` to the payload and check them. Optionally, resolve `userId` against `User` to pick up role changes and deletions.

### N3 (Medium): moderation-case resolution is check-then-act outside the transaction

- **Where:** `src/services/moderationService.ts:39-47` reads the case and checks for a terminal state **before** `runInTransaction` (`:49`). `resolveCase()` then updates `where: { id }` with no status predicate (`src/repositories/moderationCaseRepository.ts:126-127`).
- **Why it matters:** this is the same pattern finding 4 fixed for postings, left unfixed for cases. Two moderators who click Resolve and Dismiss together both pass the guard. Both write, and both audit with `previousStatus: "OPEN"`, so the audit trail claims two terminal transitions. A scratch model of this control flow, run with `node --test`, shows both requests fulfilled, two audit entries, and last writer wins.
- **Suggestion:** mirror `updatePostingDecision`: run `updateMany({ where: { id, status: { in: ["OPEN", "IN_REVIEW"] } } })` inside the transaction and return 409 on `count === 0`.

### N4 (Medium): case and posting states are not linked

- Approving or rejecting a `FLAGGED` posting (`postingService.ts:28-35`) leaves its moderation case `OPEN`. The moderation panel keeps showing a case for a posting that is already decided.
- Resolving or dismissing a case (`moderationService.ts:49-70`) leaves the posting `FLAGGED`. "Dismissed, no violation" does not return the posting to review or approve it.
- Neither direction is wrong by itself, but the rule is undocumented. A reviewer must now act twice, in two panels, with no link between the actions.

### N5 (Low): unused or unreachable model surface

- `IN_REVIEW` (`src/types/domain.ts:46`) and `assignedToId` are never written. Only the list filter reads `assignedToId` (`moderationCaseRepository.ts:71`).
- `audit.read` (`src/lib/auth/roles.ts:27`) has no route.
- `posting.create` has a route (`POST /api/postings`) but no UI. Because `ADMIN` and `REVIEWER` hold both `posting.create` and `posting.decide` (`roles.ts:19-29`), one reviewer can create a posting and approve it. Nothing enforces separation of duties.
- `useUpdateSavedSearch` (`src/hooks/useSavedSearches.ts:44-54`) and `getOptionalSessionFromCookieStore` (`session.ts:139-141`) have no callers.
- Saved-search filters accept `moderationStatus` (`src/lib/validation/savedSearchSchemas.ts:24`), but `postingListQuerySchema` (`postingSchemas.ts:24-32`) has no such key. When the UI restores a saved search, the key is sent as a query parameter and dropped by Zod's default unknown-key stripping.

### N6 (Unverified, needs a run with dependencies installed): strict UUID validation versus seeded ids

`zod` is locked at 4.3.6 (`package-lock.json`). Zod 4's `z.string().uuid()` follows the RFC variant and version rules. The seeded ids, such as company `10000000-0000-0000-0000-000000000001` (`prisma/seed.ts:36`), have version nibble `0`. If the stricter check applies, `createPostingSchema.companyId` (`postingSchemas.ts:36`) and the `assignedToId` filter would reject seeded ids with 400. This was **not executed**, because zod is not installed here. Check it with `postingSchemas.createPostingSchema.safeParse({ companyId: "10000000-0000-0000-0000-000000000001", ... })` once dependencies are installed. If it fails, `z.guid()` is the permissive alternative.

## Checks run for this re-verification

`node --test` on scratch copies of pure logic, with nothing installed: **8 tests, 8 passed.** The checks covered:

- the cookie round trip and rejection of a tampered role;
- forging with the fallback secret (N2);
- server-side non-expiry (N2);
- the `Set-Cookie`-as-`Cookie` parsing used by `tests/unit/authPermission.test.ts`;
- the decision matrix (5 legal pairs out of 18);
- `searchParamsToObject` dropping empty values;
- the conditional-update race (one wins, one 409);
- the unconditional case-resolution race (both win, N3).

The repository's own Vitest suite was not run.
