// Regression: process.exit() right after a large write cut the piped JSON off in the middle.
// Runs bin/penny.js, so build first.

import { describe, it, expect } from "vitest";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const bin = join(dirname(fileURLToPath(import.meta.url)), "..", "bin", "penny.js");
const COUNT = 8000; // several MB of JSON, far more than a pipe holds

describe("review --json · a large report reaches the pipe whole", () => {
  it("prints every finding as valid JSON and still exits 1", () => {
    const dir = mkdtempSync(join(tmpdir(), "penny-review-pipe-"));
    try {
      writeFileSync(join(dir, "access.ts"), 'if (sub.status === "active") grant();\n'.repeat(COUNT), "utf8");
      const r = spawnSync("node", [bin, "review", dir, "--json"], { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
      expect(r.status).toBe(1);
      expect(JSON.parse(r.stdout)).toHaveLength(COUNT);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
