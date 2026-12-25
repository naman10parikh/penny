// Regression: 2026-03-25.dahlia removed the Checkout ui_mode values hosted, embedded and custom
// (now hosted_page, embedded_page and elements). The plan used to name the removed values.

import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { buildWirePlan } from "../src/wire/router.js";
import { ProductSpecSchema } from "../src/wire/spec.js";

const EXAMPLE = join(import.meta.dirname, "..", "examples", "saas-pro.json");

function checkoutStep(uiMode: string, apiVersion: string): string {
  const raw = JSON.parse(readFileSync(EXAMPLE, "utf8")) as { checkout: Record<string, unknown> };
  const spec = ProductSpecSchema.parse({ ...raw, apiVersion, checkout: { ...raw.checkout, uiMode } });
  return buildWirePlan(spec).find((s) => s.id === "scaffold.checkout")!.description;
}

describe("wire plan · the Checkout ui_mode exists in the pinned API version", () => {
  it("names the Dahlia value for each mode", () => {
    expect(checkoutStep("hosted", "2026-05-27.dahlia")).toContain('"hosted_page"');
    expect(checkoutStep("embedded", "2026-05-27.dahlia")).toContain('"embedded_page"');
    expect(checkoutStep("custom", "2026-05-27.dahlia")).toContain('"elements"');
  });

  it("accepts a spec that already uses the Dahlia name", () => {
    expect(checkoutStep("hosted_page", "2026-05-27.dahlia")).toContain('"hosted_page"');
  });

  it("keeps the old name for a version before the change", () => {
    expect(checkoutStep("hosted", "2025-03-31.basil")).toContain('"hosted"');
  });

  it("still refuses an unknown mode", () => {
    expect(() => checkoutStep("popup", "2026-05-27.dahlia")).toThrow();
  });
});
