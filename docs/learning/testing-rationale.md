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
