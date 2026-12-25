// Regression: --expires promises unix-ms or an ISO date. Date.parse also took 12/01/2027 and read it as
// 1 December, so a token meant to end on 12 January was recorded with almost eleven more months (O-11).

import { describe, it, expect } from "vitest";
import { parseExpiry, validateSptScope } from "../src/spt.js";

const NOW = Date.parse("2026-12-25T00:00:00Z");
const base = { sellerId: "acct_1", capAmount: 5000, agentId: "a1", now: NOW };

describe("SPT expiry · only unix-ms or an ISO date (O-11)", () => {
  it("refuses a day/month date that can be read two ways", () => {
    expect(parseExpiry("12/01/2027")).toBeUndefined();
    const v = validateSptScope({ ...base, expiresAt: parseExpiry("12/01/2027") });
    expect(v.ok).toBe(false);
    if (!v.ok) expect(v.reason).toMatch(/O-11/);
  });

  it("refuses other non-ISO text", () => {
    expect(parseExpiry("Dec 1, 2027")).toBeUndefined();
  });

  it("still accepts ISO dates and unix-ms", () => {
    expect(parseExpiry("2027-01-12")).toBe(Date.UTC(2027, 0, 12));
    expect(parseExpiry("2027-01-12T00:00:00Z")).toBe(Date.UTC(2027, 0, 12));
    expect(parseExpiry(String(Date.UTC(2027, 0, 12)))).toBe(Date.UTC(2027, 0, 12));
  });
});
