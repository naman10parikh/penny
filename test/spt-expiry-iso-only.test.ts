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

  it("refuses a day that does not exist, which Date.parse moves to the next month", () => {
    expect(parseExpiry("2027-06-31")).toBeUndefined(); // was 1 July
    expect(parseExpiry("2027-02-29T10:00:00Z")).toBeUndefined(); // was 1 March
    expect(parseExpiry("2028-02-29")).toBe(Date.UTC(2028, 1, 29));
  });

  it("refuses other text after the date, which Date.parse can read as another day", () => {
    expect(parseExpiry("2027-01-12 junk")).toBeUndefined(); // was 1 June: "jun"
    expect(parseExpiry("2027-01-12 10:00-99")).toBeUndefined(); // was 16 January
    expect(parseExpiry("2027-01-12 10:00 UTC")).toBe(Date.UTC(2027, 0, 12, 10));
  });

  it("refuses a time without its zone, which Date.parse reads in the zone of the machine", () => {
    expect(parseExpiry("2027-01-12T10:00")).toBeUndefined(); // was 10:00 in Seattle or 10:00 in Delhi
    expect(parseExpiry("2027-01-12 10:00:30.5")).toBeUndefined();
    expect(parseExpiry("2027-01-12T10:00+05:30")).toBe(Date.UTC(2027, 0, 12, 4, 30));
  });

  it("still accepts ISO dates and unix-ms", () => {
    expect(parseExpiry("2027-01-12")).toBe(Date.UTC(2027, 0, 12));
    expect(parseExpiry("2027-01-12T00:00:00Z")).toBe(Date.UTC(2027, 0, 12));
    expect(parseExpiry(String(Date.UTC(2027, 0, 12)))).toBe(Date.UTC(2027, 0, 12));
  });
});
