// hooks/pretooluse-billing-guard.sh: a variable named rawBody is not proof of a raw-body read.

import { describe, it, expect } from "vitest";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const REPO = join(dirname(fileURLToPath(import.meta.url)), "..");

function guardStderr(content: string): string {
  const data = mkdtempSync(join(tmpdir(), "penny-guard-"));
  try {
    const r = spawnSync("bash", [join(REPO, "hooks", "pretooluse-billing-guard.sh")], {
      encoding: "utf8",
      input: JSON.stringify({ tool_name: "Write", tool_input: { file_path: "/tmp/hook.ts", content } }),
      env: { ...process.env, CLAUDE_PLUGIN_DATA: data },
    });
    expect(r.status).toBe(0);
    return r.stderr;
  } finally {
    rmSync(data, { recursive: true, force: true });
  }
}

describe("billing guard: the name rawBody", () => {
  it("warns when rawBody holds parsed JSON", () => {
    const err = guardStderr(
      "const rawBody = await req.json();\nstripe.webhooks.constructEvent(JSON.stringify(rawBody), sig, secret);\n",
    );
    expect(err).toContain("WARN — P-04");
  });

  it("stays quiet when rawBody comes from a raw-body helper", () => {
    const err = guardStderr(
      "const rawBody = await readRaw(req);\nstripe.webhooks.constructEvent(rawBody, sig, secret);\nconst event = JSON.parse(rawBody);\n",
    );
    expect(err).not.toContain("P-04");
  });
});
