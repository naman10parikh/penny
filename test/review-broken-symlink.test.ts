// Regression: a broken symlink in the scanned folder used to throw ENOENT and lose every finding.

import { describe, it, expect } from "vitest";
import { mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { scanPath } from "../src/review/scan.js";

describe("review · a broken symlink does not hide findings", () => {
  it("skips the link and still reports P-04 in the real file", () => {
    const dir = mkdtempSync(join(tmpdir(), "penny-review-link-"));
    try {
      symlinkSync(join(dir, "deleted.ts"), join(dir, "old.ts"));
      writeFileSync(join(dir, "webhook.ts"), "const body = await req.json();\n", "utf8");
      const findings = scanPath(dir);
      expect(findings.map((f) => f.pitfallId)).toEqual(["P-04"]);
      expect(findings[0].file).toBe(join(dir, "webhook.ts"));
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
