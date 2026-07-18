/**
 * What this file does:
 * Exposes demo session read, write, and clear endpoints backed by a signed HttpOnly cookie.
 *
 * What calls it:
 * `src/hooks/useAdminSession.ts` calls GET, POST, and DELETE `/api/session`.
 *
 * What it calls:
 * `src/lib/auth/session.ts`, `src/lib/auth/demoUsers.ts`, and `src/lib/http/withApiHandler.ts`.
 *
 * Junior pitfall:
 * Treating demo auth as "just frontend state" instead of making the backend own the trusted identity source.
 */

import { z } from "zod";
import { demoRoleOptions, getDemoSessionForRole } from "@/lib/auth/demoUsers";
import { createClearedSessionCookieHeader, createSessionCookieHeader, getOptionalSession } from "@/lib/auth/session";
import { readJsonBody } from "@/lib/http/body";
import { withApiHandler } from "@/lib/http/withApiHandler";

export const runtime = "nodejs";

const setSessionSchema = z.object({
  role: z.enum(demoRoleOptions)
});

export const GET = withApiHandler(async (request) => {
  return Response.json({
    session: getOptionalSession(request),
    availableRoles: demoRoleOptions
  });
});

export const POST = withApiHandler(async (request) => {
  const input = setSessionSchema.parse(await readJsonBody<{ role: string }>(request));
  const session = getDemoSessionForRole(input.role);

  // ⚠️ SENIOR NOTE: The browser never chooses its own identity payload; the server maps a requested demo role to a trusted seeded session.
  return Response.json(
    {
      session,
      availableRoles: demoRoleOptions
    },
    {
      headers: {
        "Set-Cookie": createSessionCookieHeader(session)
      }
    }
  );
});

export const DELETE = withApiHandler(async () => {
  return Response.json(
    {
      session: null,
      availableRoles: demoRoleOptions
    },
    {
      headers: {
        "Set-Cookie": createClearedSessionCookieHeader()
      }
    }
  );
});
