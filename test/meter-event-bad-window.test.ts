// Regression: an unparseable `now` or billing period (NaN) must be a loud reject. Every comparison with
// NaN is false, so the guard used to skip its checks and ACCEPT the event (S-09 / P-09).

import { describe, it, expect } from "vitest";
import { validateMeterEventTimestamp } from "../src/wire/meter-event.js";

const NOW = Date.parse("2026-06-13T12:00:00Z");
const EVENT = Date.parse("2026-06-13T11:00:00Z");
const START = Date.parse("2026-06-01T00:00:00Z");
const END = Date.parse("2026-06-30T23:59:59Z");
const BAD = Date.parse("2026-13-01"); // month 13 → NaN

describe("meter event guard · an unparseable window is rejected (S-09 / P-09)", () => {
  it("rejects when the billing period start or end is not a valid date", () => {
    expect(Number.isNaN(BAD)).toBe(true);
    for (const period of [
      { startMs: START, endMs: BAD },
      { startMs: BAD, endMs: END },
    ]) {
      const r = validateMeterEventTimestamp(EVENT, NOW, period);
      expect(r.accepted).toBe(false);
      expect(r.reason).toBe("outside_period");
      expect(r.message).toMatch(/S-09/);
    }
  });

  it("rejects when the current time is not a valid date, even for a very old event", () => {
    const r = validateMeterEventTimestamp(Date.parse("2020-01-01T00:00:00Z"), BAD);
    expect(r.accepted).toBe(false);
    expect(r.message).toMatch(/S-09/);
  });

  it("still accepts an in-window event with a valid period", () => {
    expect(validateMeterEventTimestamp(EVENT, NOW, { startMs: START, endMs: END }).accepted).toBe(true);
  });
});
