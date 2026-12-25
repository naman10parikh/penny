// Regression: P-05 only saw fixed idempotency keys of 12 characters or fewer.

import { describe, it, expect } from "vitest";
import { scanText } from "../src/review/scan.js";

const p05 = (text: string) => scanText("charge.ts", text).filter((f) => f.pitfallId === "P-05");

describe("review · P-05 catches a fixed idempotency key of any length", () => {
  it.each(["charge", "checkout-session-create", "3f1c2a9e-5b7d-4c1e-9a55-0d2f6b8e7c10"])("flags the fixed key %s", (key) => {
    expect(p05(`create(params, { idempotencyKey: "${key}" });`)).toHaveLength(1);
  });

  it.each(["randomUUID()", "`checkout-session-${orderId}`", "'checkout-session-' + orderId"])(
    "leaves a per-operation key alone: %s",
    (expr) => {
      expect(p05(`create(params, { idempotencyKey: ${expr} });`)).toHaveLength(0);
    },
  );
});
