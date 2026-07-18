# Load-Bearing Files

## src/lib/auth/session.ts
- What it does: Verifies the signed session cookie and rejects missing or tampered identity.
- What calls it: Every protected route in `src/app/api/postings/route.ts`, `src/app/api/postings/[postingId]/decision/route.ts`, `src/app/api/moderation/route.ts`, `src/app/api/moderation/[caseId]/route.ts`, `src/app/api/saved-searches/route.ts`, and `src/app/api/saved-searches/[searchId]/route.ts`.
- What it calls: Node `crypto` plus `src/lib/http/errors.ts`.
- What would break or become insecure if this file were wrong: Any browser client could forge admin identity and bypass RBAC.
- What a junior engineer would likely miswrite here: Reading role claims from headers or local storage without server verification.

## src/lib/auth/roles.ts
- What it does: Defines the permission matrix and enforces it with `requirePermission()`.
- What calls it: `src/services/postingService.ts`, `src/services/moderationService.ts`, `src/services/savedSearchService.ts`.
- What it calls: `src/lib/http/errors.ts`.
- What would break or become insecure if this file were wrong: Protected endpoints would either leak access or reject legitimate roles inconsistently.
- What a junior engineer would likely miswrite here: Inline `if (role === "ADMIN")` checks spread across unrelated files.

## src/services/postingService.ts
- What it does: Owns posting queue reads, posting creation, approval/rejection/flagging, audit writes, and moderation-case creation.
- What calls it: `src/app/api/postings/route.ts` and `src/app/api/postings/[postingId]/decision/route.ts`.
- What it calls: `src/lib/auth/roles.ts`, `src/repositories/postingRepository.ts`, `src/repositories/moderationCaseRepository.ts`, `src/repositories/auditLogRepository.ts`.
- What would break or become insecure if this file were wrong: Posting workflow rules, race handling, and audit history would drift or silently corrupt.
- What a junior engineer would likely miswrite here: Updating posting status without a transition guard or without a transaction.

## src/repositories/postingRepository.ts
- What it does: Owns queue query shape and optimistic status updates.
- What calls it: `src/services/postingService.ts`.
- What it calls: `src/repositories/prisma.ts`.
- What would break or become insecure if this file were wrong: Pagination could drift from counts, query filters could leak data, and concurrent decisions could overwrite each other.
- What a junior engineer would likely miswrite here: Performing an unconditional `update()` by `id` after reading stale state.

## src/repositories/unitOfWork.ts
- What it does: Creates repository sets around either the shared Prisma client or a transaction client.
- What calls it: `src/services/serviceDeps.ts`.
- What it calls: Repository factories and Prisma `$transaction()`.
- What would break or become insecure if this file were wrong: Multi-write workflows could partially commit or mix transactional and non-transactional clients.
- What a junior engineer would likely miswrite here: Letting nested code fall back to the global Prisma client inside a transaction.

## src/app/api/postings/[postingId]/decision/route.ts
- What it does: Accepts posting decision commands over HTTP.
- What calls it: `src/hooks/usePostings.ts`, and indirectly `src/components/dashboard/PostingQueue.tsx`.
- What it calls: `src/lib/auth/session.ts`, `src/lib/http/body.ts`, `src/lib/validation/postingSchemas.ts`, `src/services/postingService.ts`.
- What would break or become insecure if this file were wrong: Clients could bypass validation or target the wrong posting id.
- What a junior engineer would likely miswrite here: Accepting arbitrary next status from the body instead of a validated command.

## src/services/savedSearchService.ts
- What it does: Owns owner-scoped saved-search CRUD and audit logging.
- What calls it: `src/app/api/saved-searches/route.ts` and `src/app/api/saved-searches/[searchId]/route.ts`.
- What it calls: `src/lib/auth/roles.ts`, `src/repositories/savedSearchRepository.ts`, `src/repositories/auditLogRepository.ts`.
- What would break or become insecure if this file were wrong: One admin could see or mutate another admin's saved searches.
- What a junior engineer would likely miswrite here: Accepting `ownerId` from the request body instead of using `session.userId`.

## src/repositories/savedSearchRepository.ts
- What it does: Enforces owner scoping on every saved-search query and write.
- What calls it: `src/services/savedSearchService.ts`.
- What it calls: `src/repositories/prisma.ts`.
- What would break or become insecure if this file were wrong: Ownership isolation for saved searches would be lost.
- What a junior engineer would likely miswrite here: Re-reading or deleting by `id` alone after an owner-scoped write.

## src/hooks/useAdminSession.ts
- What it does: Boots the current session and changes it through the `/api/session` endpoint.
- What calls it: `src/components/dashboard/AdminDashboard.tsx`.
- What it calls: `src/hooks/apiClient.ts` and `src/app/api/session/route.ts`.
- What would break or become insecure if this file were wrong: The UI could drift from the backend session or keep stale protected caches after sign-out.
- What a junior engineer would likely miswrite here: Switching roles only in React state without clearing or rekeying protected queries.

## src/lib/validation/postingSchemas.ts
- What it does: Defines the posting query, create, and decision schemas.
- What calls it: Posting route files under `src/app/api/postings`.
- What it calls: Zod and enum arrays from `src/types/domain.ts`.
- What would break or become insecure if this file were wrong: Invalid commands or ambiguous rejection/flag payloads would reach service code.
- What a junior engineer would likely miswrite here: Treating validation as a UI-only concern.
