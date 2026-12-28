// Regression: a spec with "unitAmount": 29.00 was read as 29 cents, because JSON.parse cannot tell 29.00 from 29,
// while 29.99 was refused as a dollar amount.

import { describe, it, expect } from "vitest";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { loadSpec, type SpecParse } from "../src/wire/spec.js";

const EXAMPLE = readFileSync(join(import.meta.dirname, "..", "examples", "saas-pro.json"), "utf8");

function load(text: string): SpecParse {
  const dir = mkdtempSync(join(tmpdir(), "penny-spec-"));
  writeFileSync(join(dir, "spec.json"), text);
  const parsed = loadSpec(join(dir, "spec.json"));
  rmSync(dir, { recursive: true, force: true });
  return parsed;
}

describe("spec · unitAmount is whole cents, as it is written", () => {
  it.each(["29.00", "29.0", "2.9e1", "29e2"])("refuses %s", (typed) => {
    const parsed = load(EXAMPLE.replace(": 2900", `: ${typed}`));
    expect(parsed.ok ? "accepted" : parsed.error).toContain(`unitAmount ${typed} must be a whole number`);
  });

  it("still accepts 2900, and a description that only talks about an amount", () => {
    const text = EXAMPLE.replace("The Pro tier.", 'Set \\"unitAmount\\": 29.00 for dollars.');
    const parsed = load(text);
    expect(text).not.toBe(EXAMPLE);
    expect(parsed.ok && parsed.spec.prices[0].unitAmount).toBe(2900);
  });
});
