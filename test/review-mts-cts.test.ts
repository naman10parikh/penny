// Regression: .mts and .cts are TypeScript too, but the review skipped them without a word.

import { describe, it, expect } from "vitest";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { scanPath } from "../src/review/scan.js";

describe("review · every TypeScript extension is scanned", () => {
  it.each(["webhook.mts", "webhook.cts"])("reports P-04 in %s", (name) => {
    const dir = mkdtempSync(join(tmpdir(), "penny-review-ext-"));
    try {
      writeFileSync(join(dir, name), "const body = await req.json();\n", "utf8");
      expect(scanPath(dir).map((f) => f.pitfallId)).toEqual(["P-04"]);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
