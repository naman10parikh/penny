// A cap is counted in the smallest currency unit, so a fraction is a dollar amount typed by mistake (O-11).

import { describe, it, expect, vi, afterEach } from "vitest";
import { Command } from "commander";
import { registerIssueSpt } from "../src/cli/issue-spt.js";
import { validateSptScope } from "../src/spt.js";

const scope = { sellerId: "acct_test", agentId: "agent", now: 1_000, expiresAt: 2_000 };

afterEach(() => {
  vi.restoreAllMocks();
});

describe("SPT cap is a whole number of the smallest currency unit (O-11)", () => {
  it("refuses 49.99, which is dollars and not cents", () => {
    const v = validateSptScope({ ...scope, capAmount: 49.99 });
    expect(v.ok).toBe(false);
    if (!v.ok) expect(v.reason).toMatch(/whole number/);
  });

  it("refuses a cap too large to count exactly", () => {
    expect(validateSptScope({ ...scope, capAmount: 1e300 }).ok).toBe(false);
  });

  it("CLI: refuses 50.00 as it refuses 49.99, and does not record it as 50 cents", () => {
    const err = vi.spyOn(process.stderr, "write").mockReturnValue(true);
    vi.spyOn(process.stdout, "write").mockReturnValue(true);
    vi.spyOn(process, "exit").mockImplementation(() => {
      throw new Error("exit");
    });
    const program = new Command();
    registerIssueSpt(program);
    const args = ["issue-spt", "--seller", "acct_test", "--cap", "50.00", "--expires", "2099-01-01"];
    expect(() => program.parse(args, { from: "user" })).toThrow("exit");
    expect(String(err.mock.calls[0]?.[0])).toMatch(/REFUSED.*whole number/);
  });

  it("still accepts 4999", () => {
    expect(validateSptScope({ ...scope, capAmount: 4999 }).ok).toBe(true);
  });
});
