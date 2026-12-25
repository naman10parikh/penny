// Regression: P-15 flagged a variable whose name only starts with "default" (S-16).

import { describe, it, expect } from "vitest";
import { scanText } from "../src/review/scan.js";

const p15 = (text: string) => scanText("price.ts", text).filter((f) => f.pitfallId === "P-15");

describe("review · P-15 matches the whole word (P-15 / S-16)", () => {
  it("accepts an explicit value held in a variable", () => {
    expect(p15("stripe.prices.create({ currency, tax_behavior: defaultTaxBehavior });")).toHaveLength(0);
  });

  it("still flags the default and unspecified values", () => {
    expect(p15("stripe.prices.create({ currency, tax_behavior: 'default' });")).toHaveLength(1);
    expect(p15('stripe.prices.create({ currency, tax_behavior: "unspecified" });')).toHaveLength(1);
  });
});
