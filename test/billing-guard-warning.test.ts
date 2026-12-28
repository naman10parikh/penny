// hooks/pretooluse-billing-guard.sh: the P-04 warning must reach Claude. Claude Code does not show
// Claude the stderr of a hook that exits 0, so the warning has to be on stdout as JSON too.

import { describe, it, expect } from "vitest";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const REPO = join(dirname(fileURLToPath(import.meta.url)), "..");

function guard(content: string): { status: number | null; stdout: string } {
  const data = mkdtempSync(join(tmpdir(), "penny-guard-"));
  try {
    const r = spawnSync("bash", [join(REPO, "hooks", "pretooluse-billing-guard.sh")], {
      encoding: "utf8",
      input: JSON.stringify({ tool_name: "Write", tool_input: { file_path: "/tmp/hook.ts", content } }),
      env: { ...process.env, CLAUDE_PLUGIN_DATA: data },
    });
    return { status: r.status, stdout: r.stdout };
  } finally {
    rmSync(data, { recursive: true, force: true });
  }
}

describe("billing guard: P-04 warning", () => {
  it("allows the write and gives Claude the warning as context", () => {
    const r = guard(
      "const body = await req.json();\nstripe.webhooks.constructEvent(JSON.stringify(body), sig, secret);\n",
    );
    expect(r.status).toBe(0);
    expect(r.stdout).not.toBe("");
    const out = JSON.parse(r.stdout).hookSpecificOutput;
    expect(out.hookEventName).toBe("PreToolUse");
    expect(out.additionalContext).toContain("P-04");
    expect(out.permissionDecision).toBeUndefined();
  });

  it("still warns when only a comment names the raw read", () => {
    const r = guard(
      "// TODO: switch to req.text()\nconst body = await req.json(); // not express.raw\nstripe.webhooks.constructEvent(JSON.stringify(body), sig, secret);\n",
    );
    expect(r.status).toBe(0);
    expect(r.stdout).toContain("P-04");
  });

  it("says nothing for a handler that reads the raw body", () => {
    const r = guard("const raw = await req.text();\nstripe.webhooks.constructEvent(raw, sig, secret);\n");
    expect(r.status).toBe(0);
    expect(r.stdout).toBe("");
  });
});
