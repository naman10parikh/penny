// A cap is counted in the smallest currency unit, so a fraction is a dollar amount typed by mistake (O-11).

import { describe, it, expect } from "vitest";
import { validateSptScope } from "../src/spt.js";

const scope = { sellerId: "acct_test", agentId: "agent", now: 1_000, expiresAt: 2_000 };

describe("SPT cap is a whole number of the smallest currency unit (O-11)", () => {
  it("refuses 49.99, which is dollars and not cents", () => {
    const v = validateSptScope({ ...scope, capAmount: 49.99 });
    expect(v.ok).toBe(false);
    if (!v.ok) expect(v.reason).toMatch(/whole number/);
  });

  it("refuses a cap too large to count exactly", () => {
    expect(validateSptScope({ ...scope, capAmount: 1e300 }).ok).toBe(false);
  });

  it("still accepts 4999", () => {
    expect(validateSptScope({ ...scope, capAmount: 4999 }).ok).toBe(true);
  });
});
