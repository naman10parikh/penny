// Regression: a second `penny wire --target` replaced fulfill.ts, where the README tells people to put their own code.
// Runs the command in process, so it needs no build.

import { describe, it, expect, vi, afterEach } from "vitest";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Command } from "commander";
import { registerWire } from "../src/wire/command.js";

const SPEC = join(import.meta.dirname, "..", "examples", "saas-pro.json");

function wire(target: string): { code: unknown; said: string } {
  vi.restoreAllMocks();
  vi.spyOn(process.stdout, "write").mockReturnValue(true);
  const stderr = vi.spyOn(process.stderr, "write").mockReturnValue(true);
  const exit = vi.spyOn(process, "exit").mockImplementation(() => {
    throw new Error("exit");
  });
  const program = new Command();
  registerWire(program);
  expect(() => program.parse(["node", "penny", "wire", "--product", SPEC, "--target", target])).toThrow("exit");
  return { code: exit.mock.calls[0]?.[0], said: stderr.mock.calls.join("") };
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("penny wire --target twice", () => {
  it("keeps the user's own fulfill.ts, names it and exits 1; an unchanged folder may be written again", () => {
    const target = mkdtempSync(join(tmpdir(), "penny-wire-"));
    expect(wire(target).code).toBe(0);
    expect(wire(target).code).toBe(0);
    writeFileSync(join(target, "fulfill.ts"), "export const mine = grantAccess;\n");
    const second = wire(target);
    expect(second.code).toBe(1);
    expect(second.said).toContain("fulfill.ts already in");
    expect(readFileSync(join(target, "fulfill.ts"), "utf8")).toBe("export const mine = grantAccess;\n");
    rmSync(target, { recursive: true, force: true });
  });
});
