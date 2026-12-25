// Regression: P-14 written as a guard clause (`!== "active"`) used to pass the review unseen (S-15).

import { describe, it, expect } from "vitest";
import { scanText } from "../src/review/scan.js";

const p14 = (text: string) => scanText("access.ts", text).filter((f) => f.pitfallId === "P-14");

describe("review · P-14 is caught in both directions (P-14 / S-15)", () => {
  it("flags the guard clause", () => {
    expect(p14('if (subscription.status !== "active") return deny();')).toHaveLength(1);
    expect(p14("if (sub.status != 'active') return deny();")).toHaveLength(1);
  });

  it("still flags the plain comparison and ignores other statuses", () => {
    expect(p14('if (sub.status === "active") grant();')).toHaveLength(1);
    expect(p14('if (sub.status !== "canceled") keep();')).toHaveLength(0);
  });
});
