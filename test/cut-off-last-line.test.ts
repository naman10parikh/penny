// Regression: a new entry was glued to a last line without a line break (an editor saved the file that way, or a full
// disk cut the line off). A glued line is not JSON, so entries were lost without a word: a recorded meter could be
// created again (O-07 / P-10), and a money action had no audit line (JTBD-0).

import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { appendAudit, auditLogPath } from "../src/mcp/audit.js";
import { logRun, runsLogPath } from "../src/obs/log-run.js";
import { aggregate } from "../src/obs/runs-view.js";
import { declaredMeterNames, recordMeter } from "../src/wire/meter-registry.js";

let dir: string;

// The logs live under the repo root. Point it at a temp folder, so no other test reads a cut-off line.
vi.mock("../src/brain-refs.js", async (original) => ({
  ...(await original<typeof import("../src/brain-refs.js")>()),
  repoRoot: () => dir,
}));

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "penny-cut-off-"));
  mkdirSync(join(dir, "logs"));
});

afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

describe("append-only files · a last line without a line break costs no other entry", () => {
  it("still refuses both meters after an editor dropped the last line break", () => {
    const file = join(dir, "logs", "meters.json");
    recordMeter({ name: "api_calls", aggregation: "sum", unit: "call" }, file);
    writeFileSync(file, readFileSync(file, "utf8").trimEnd(), "utf8");
    recordMeter({ name: "tokens", aggregation: "sum", unit: "token" }, file);
    expect([...declaredMeterNames(file)]).toEqual(["api_calls", "tokens"]);
  });

  it("keeps the audit line and the run line that follow a line cut in half", () => {
    writeFileSync(auditLogPath(), '{"ts":"2026-12-27T00:00:00.000Z","id":"cut o', "utf8");
    writeFileSync(runsLogPath(), '{"ts":"2026-12-27T00:00:00.000Z","comma', "utf8");
    const auditId = appendAudit({ action: "issue-spt", brainRef: "O-11 / S-13", detail: { capAmount: 4999 } });
    logRun({ command: "issue-spt", durationMs: 1, exitCode: 0, auditId });
    const { audits, runs } = aggregate();
    expect(audits.map((a) => a.id)).toEqual([auditId]);
    expect(runs.map((r) => r.auditId)).toEqual([auditId]);
  });
});
