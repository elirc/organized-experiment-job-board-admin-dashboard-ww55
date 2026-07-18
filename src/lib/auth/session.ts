/**
 * What this file does:
 * Verifies and reads the signed admin session cookie used by the dashboard.
 *
 * What calls it:
 * API route handlers under `src/app/api/.../route.ts` call `requireSession()` before touching services, and
 * `src/app/api/session/route.ts` calls the cookie helpers to mint and clear demo sessions.
 *
 * What it calls:
 * Node `crypto` for HMAC signing, `src/types/domain.ts` for role validation, and `src/lib/http/errors.ts` for 401 failures.
 *
 * Junior pitfall:
 * Accepting role claims directly from browser headers instead of verifying a trusted server-issued cookie.
 */

import { createHmac, timingSafeEqual } from "node:crypto";
import { UnauthorizedError } from "@/lib/http/errors";
import type { AuthSession } from "@/types/domain";
import { isUserRole } from "@/types/domain";

type CookieReader = {
  get(name: string): { value: string } | undefined;
};

type SessionPayload = {
  userId: string;
  role: string;
  email?: string;
};

const SESSION_COOKIE_NAME = "job_board_admin_session";
const SESSION_SECRET = process.env.AUTH_SESSION_SECRET ?? "local-demo-session-secret";

function encodeBase64Url(value: string): string {
  return Buffer.from(value, "utf8").toString("base64url");
}

function decodeBase64Url(value: string): string {
  return Buffer.from(value, "base64url").toString("utf8");
}

function signPayload(encodedPayload: string): string {
  return createHmac("sha256", SESSION_SECRET).update(encodedPayload).digest("base64url");
}

function parseCookieHeader(cookieHeader: string | null): Record<string, string> {
  if (!cookieHeader) {
    return {};
  }

  return cookieHeader.split(";").reduce<Record<string, string>>((acc, pair) => {
    const [rawKey, ...rest] = pair.trim().split("=");
    if (!rawKey || rest.length === 0) {
      return acc;
    }

    acc[rawKey] = rest.join("=");
    return acc;
  }, {});
}

function parseVerifiedSession(cookieValue: string | undefined): AuthSession | null {
  if (!cookieValue) {
    return null;
  }

  const [encodedPayload, signature] = cookieValue.split(".");
  if (!encodedPayload || !signature) {
    return null;
  }

  const expectedSignature = signPayload(encodedPayload);
  const signatureBuffer = Buffer.from(signature);
  const expectedBuffer = Buffer.from(expectedSignature);

  if (signatureBuffer.length !== expectedBuffer.length || !timingSafeEqual(signatureBuffer, expectedBuffer)) {
    return null;
  }

  try {
    const parsed = JSON.parse(decodeBase64Url(encodedPayload)) as SessionPayload;
    if (!parsed.userId || !isUserRole(parsed.role)) {
      return null;
    }

    return {
      userId: parsed.userId,
      role: parsed.role,
      email: parsed.email
    };
  } catch {
    return null;
  }
}

export function createSignedSessionCookieValue(session: AuthSession): string {
  const encodedPayload = encodeBase64Url(
    JSON.stringify({
      userId: session.userId,
      role: session.role,
      email: session.email
    })
  );

  return `${encodedPayload}.${signPayload(encodedPayload)}`;
}

export function createSessionCookieHeader(session: AuthSession): string {
  return [
    `${SESSION_COOKIE_NAME}=${createSignedSessionCookieValue(session)}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    process.env.NODE_ENV === "production" ? "Secure" : "",
    "Max-Age=28800"
  ]
    .filter(Boolean)
    .join("; ");
}

export function createClearedSessionCookieHeader(): string {
  return [
    `${SESSION_COOKIE_NAME}=`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    process.env.NODE_ENV === "production" ? "Secure" : "",
    "Max-Age=0"
  ]
    .filter(Boolean)
    .join("; ");
}

export function getOptionalSession(request: Request): AuthSession | null {
  const cookies = parseCookieHeader(request.headers.get("cookie"));
  return parseVerifiedSession(cookies[SESSION_COOKIE_NAME]);
}

export function getOptionalSessionFromCookieStore(cookieStore: CookieReader): AuthSession | null {
  return parseVerifiedSession(cookieStore.get(SESSION_COOKIE_NAME)?.value);
}

export async function requireSession(request: Request): Promise<AuthSession> {
  const session = getOptionalSession(request);

  // ⚠️ SENIOR NOTE: The API trusts only the signed cookie because request headers can be forged by any browser client.
  if (!session) {
    throw new UnauthorizedError("Missing or invalid admin session");
  }

  return session;
}
