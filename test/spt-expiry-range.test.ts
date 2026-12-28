// Regression: an expiry above the largest possible Date (8.64e15 ms) is no real date, so the token would
// never expire. The scope check used to accept it, and the CLI then crashed on toISOString() (O-11).

import { describe, it, expect } from "vitest";
import { parseExpiry, validateSptScope } from "../src/spt.js";

const NOW = Date.parse("2026-06-13T12:00:00Z");
const base = { sellerId: "acct_1", capAmount: 5000, agentId: "a1", now: NOW };

describe("SPT scope · the expiry must be a real date (O-11)", () => {
  it("refuses Number.MAX_SAFE_INTEGER as an expiry", () => {
    const v = validateSptScope({ ...base, expiresAt: parseExpiry(Number.MAX_SAFE_INTEGER) });
    expect(v.ok).toBe(false);
    if (!v.ok) expect(v.reason).toMatch(/O-11/);
  });

  it("refuses unix time in microseconds, which is the year 59009 when it is read as milliseconds", () => {
    const v = validateSptScope({ ...base, expiresAt: parseExpiry("1800000000000000") });
    expect(v.ok).toBe(false);
    if (!v.ok) expect(v.reason).toMatch(/O-11/);
    expect(validateSptScope({ ...base, expiresAt: parseExpiry("9999-12-31T23:59:59.999Z") }).ok).toBe(true);
  });

  it("still accepts a normal future expiry", () => {
    const v = validateSptScope({ ...base, expiresAt: parseExpiry("2026-07-13T12:00:00Z") });
    expect(v.ok).toBe(true);
  });
});
