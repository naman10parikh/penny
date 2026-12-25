// A run that took a money-relevant action must carry the id of its audit line (src/obs/log-run.ts, RunLine.auditId).
// The cockpit highlights a run by that id.

import { describe, it, expect } from "vitest";
import { spawnSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { auditLogPath, type AuditLine } from "../src/mcp/audit.js";
import { runsLogPath, type RunLine } from "../src/obs/log-run.js";

const REPO = join(dirname(fileURLToPath(import.meta.url)), "..");
const TSX = join(REPO, "node_modules", ".bin", "tsx");
const CLI = join(REPO, "src", "cli", "index.ts");

describe("run log links to the money-action audit line", () => {
  it("penny issue-spt writes a run line with the audit id", () => {
    const agent = `agent-${randomUUID()}`;
    const r = spawnSync(
      TSX,
      [CLI, "issue-spt", "--seller", "acct_test", "--cap", "50", "--expires", "2099-01-01", "--agent", agent],
      { cwd: REPO, encoding: "utf8" },
    );
    expect(r.status).toBe(0);

    // Other tests append to the same logs, so find our own lines by the unique agent and the audit id.
    const auditRow = readFileSync(auditLogPath(), "utf8").split("\n").find((l) => l.includes(agent));
    expect(auditRow).toBeDefined();
    const { id } = JSON.parse(auditRow as string) as AuditLine;
    const runRow = readFileSync(runsLogPath(), "utf8").split("\n").find((l) => l.includes(id));
    expect(runRow).toBeDefined();
    const run = JSON.parse(runRow as string) as RunLine;
    expect(run.auditId).toBe(id);
    expect(run.command).toBe("issue-spt");
  });
});
