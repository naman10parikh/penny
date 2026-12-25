// The RSI test-gate must fail when the eval pyramid is red (dsip.eval.gate). Runs a copy of the
// engine in a temp root with a stub penny CLI and a stub pnpm: no network, no real evals.

import { describe, it, expect } from "vitest";
import { spawnSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";

const ENGINE = join(import.meta.dirname, "..", "workflows", "rsi.workflow.js");

function runEngine(evalExit: number) {
  const root = mkdtempSync(join(tmpdir(), "penny-rsi-"));
  for (const d of ["workflows", "bin", "brain", "eval", "stub"]) mkdirSync(join(root, d));
  copyFileSync(ENGINE, join(root, "workflows", "rsi.workflow.js"));
  writeFileSync(join(root, "package.json"), '{"type":"module"}');
  // check-version stand-in: a planted version is drift (exit 1), the baseline is clean (exit 0).
  writeFileSync(join(root, "bin", "penny.js"), 'process.exit(process.argv.includes("--api-version") ? 1 : 0);\n');
  writeFileSync(join(root, "brain", "TOOL-MATRIX.md"), "2026-05-27.dahlia\n");
  writeFileSync(join(root, "eval", "run.ts"), "");
  writeFileSync(join(root, "stub", "pnpm"), `#!/bin/sh\nexit ${evalExit}\n`, { mode: 0o755 });
  return spawnSync(process.execPath, [join(root, "workflows", "rsi.workflow.js"), "--deterministic"], {
    encoding: "utf8",
    env: { ...process.env, PATH: `${join(root, "stub")}${delimiter}${process.env.PATH ?? ""}` },
  });
}

describe("RSI test-gate", () => {
  it("does not pass when the eval pyramid is red", () => {
    const r = runEngine(1);
    expect(r.stdout).toContain("eval pyramid RED");
    expect(r.stdout).toContain("validate (test-gate) — error");
    expect(r.stdout).not.toContain("gate=PASS");
    expect(r.status).toBe(1);
  });

  it("passes when the eval pyramid is green", () => {
    const r = runEngine(0);
    expect(r.stdout).toContain("gate=PASS");
    expect(r.status).toBe(0);
  });
});
