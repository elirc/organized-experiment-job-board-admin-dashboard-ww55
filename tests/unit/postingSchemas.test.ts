import { describe, expect, it } from "vitest";
import { postingDecisionSchema } from "@/lib/validation/postingSchemas";

describe("posting decision validation", () => {
  it("rejects a rejection decision without a meaningful reason", () => {
    // This catches the production failure mode where reviewers reject employers with no useful operational explanation.
    expect(() => postingDecisionSchema.parse({ action: "REJECT", reason: "bad" })).toThrow();
  });
});
