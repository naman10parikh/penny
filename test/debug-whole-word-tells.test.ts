// Regression: a tell inside another word ("meter" in "parameters") gave a wrong root cause.

import { describe, it, expect } from "vitest";
import { debugTool } from "../src/mcp/tools.js";

const refs = (symptom: string) => debugTool({ symptom }).matches.map((m) => m.brainRef).join(" ");

describe("debug · a tell must start a word", () => {
  it("does not blame metering, a shape change or a payout hold for an unrelated word", () => {
    expect(refs("Keys for idempotent requests can only be used with the same parameters")).toBe("");
    expect(refs("finance asks about a threshold")).toBe("");
  });

  it.each([
    ["every webhook 400s", "P-04"],
    ["Stripe returns HTTP400", "P-04"],
    ["StripeSignatureVerificationError in the logs", "P-04"],
    ["SIGNATURE check fails", "P-04"],
    ["current_period_end is NaN", "P-16"],
    ["isActive stays true after the card fails", "P-14"],
    ["meters under-bill at month end", "P-08"],
  ])("still matches %j", (symptom, ref) => {
    expect(refs(symptom)).toContain(ref);
  });
});
