import { describe, expect, it } from "vitest";
import { POST } from "@/app/api/postings/[postingId]/decision/route";
import { createSessionCookieHeader } from "@/lib/auth/session";

describe("posting decision endpoint authorization", () => {
  it("rejects an analyst attempting to approve a posting with 403", async () => {
    // This protects against a production bug where a read-only reporting role can call a write endpoint directly.
    const request = new Request("http://test.local/api/postings/20000000-0000-0000-0000-000000000001/decision", {
      method: "POST",
      headers: {
        cookie: createSessionCookieHeader({
          userId: "00000000-0000-0000-0000-000000000004",
          role: "ANALYST"
        })
      },
      body: JSON.stringify({ action: "APPROVE", reason: "Looks acceptable." })
    });

    const response = await POST(request, {
      params: Promise.resolve({
        postingId: "20000000-0000-0000-0000-000000000001"
      })
    });
    const body = await response.json();

    expect(response.status).toBe(403);
    expect(body.error.code).toBe("FORBIDDEN");
  });
});
