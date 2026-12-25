// The spec's apiVersion is written into the generated stripe-client.ts, so loadSpec must refuse
// anything that is not a plain Stripe version string (S-17 / O-16).

import { describe, it, expect } from "vitest";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { loadSpec } from "../src/wire/spec.js";

const EXAMPLE = join(import.meta.dirname, "..", "examples", "saas-pro.json");

function loadWithVersion(apiVersion: string) {
  const raw = JSON.parse(readFileSync(EXAMPLE, "utf8")) as Record<string, unknown>;
  const path = join(mkdtempSync(join(tmpdir(), "penny-spec-")), "spec.json");
  writeFileSync(path, JSON.stringify({ ...raw, apiVersion }), "utf8");
  return loadSpec(path);
}

describe("loadSpec apiVersion", () => {
  it("refuses a value that would add options to the generated Stripe client", () => {
    const parsed = loadWithVersion('2026-05-27.dahlia", host: "example.invalid');
    expect(parsed.ok).toBe(false);
    if (!parsed.ok) expect(parsed.error).toContain("apiVersion");
  });

  it("still accepts real Stripe version strings", () => {
    for (const v of ["2026-05-27.dahlia", "2025-03-31.basil", "2024-06-20"]) {
      expect(loadWithVersion(v).ok).toBe(true);
    }
  });
});
