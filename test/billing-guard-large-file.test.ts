// hooks/pretooluse-billing-guard.sh must block the removed usage-records call (P-08) in a file of any size.
// The bad code comes from fixtures/bad-webhook.ts, the known catch for the scanner.

import { describe, it, expect } from "vitest";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const REPO = join(dirname(fileURLToPath(import.meta.url)), "..");
const GUARD = join(REPO, "hooks", "pretooluse-billing-guard.sh");
const BAD = readFileSync(join(REPO, "fixtures", "bad-webhook.ts"), "utf8");
const FILLER = "// filler line\n".repeat(70_000); // about 1 MB, far more than a pipe holds

function guard(content: string): { status: number | null; stderr: string } {
  const dir = mkdtempSync(join(tmpdir(), "penny-guard-"));
  try {
    const r = spawnSync("bash", [GUARD], {
      encoding: "utf8",
      input: JSON.stringify({ tool_name: "Write", tool_input: { file_path: "src/usage.ts", content } }),
      env: { ...process.env, CLAUDE_PLUGIN_DATA: dir }, // keeps the guard's log out of the repository
    });
    return { status: r.status, stderr: r.stderr };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

describe("billing guard and file size (P-08)", () => {
  it("blocks the removed call in a small file", () => {
    expect(guard(BAD).status).toBe(2);
  });

  it("blocks the removed call at the top of a large file", () => {
    const r = guard(BAD + FILLER);
    expect(r.status).toBe(2);
    expect(r.stderr).toMatch(/P-08/);
  });

  it("allows a large file without the call", () => {
    expect(guard(FILLER).status).toBe(0);
  });
});
