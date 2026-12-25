// Regression: a metered price needs a Meter that already exists (P-08), but the plan created the prices in
// step 1 and the Meter in step 5.

import { describe, it, expect } from "vitest";
import { join } from "node:path";
import { buildWirePlan } from "../src/wire/router.js";
import { loadSpec } from "../src/wire/spec.js";

describe("wire plan · the Meter comes before the metered price (P-08)", () => {
  it("creates the Meter before the product and its prices", () => {
    const parsed = loadSpec(join(import.meta.dirname, "..", "examples", "saas-pro.json"));
    if (!parsed.ok) throw new Error(parsed.error);
    const ids = buildWirePlan(parsed.spec).map((s) => s.id);
    expect(ids).toContain("scaffold.meter");
    expect(ids.indexOf("scaffold.meter")).toBeLessThan(ids.indexOf("scaffold.product"));
  });
});
