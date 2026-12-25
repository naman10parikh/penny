// Regression: a link loop or an unreadable folder crashed the review, and a scan that read nothing passed as clean.

import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { chmodSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Command } from "commander";
import { reviewTool } from "../src/mcp/tools.js";
import { registerReview } from "../src/review/command.js";

const BAD = "const body = await req.json();\n";
const isRoot = process.getuid?.() === 0; // root can read everything, so chmod proves nothing
let dir: string;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "penny-review-incomplete-"));
});

afterEach(() => {
  vi.restoreAllMocks();
  process.exitCode = undefined;
  rmSync(dir, { recursive: true, force: true });
});

/** Run `penny review` from source and return its exit code and output. */
function review(...args: string[]): { code: unknown; out: string; err: string } {
  let out = "";
  let err = "";
  vi.spyOn(process.stdout, "write").mockImplementation((s) => ((out += String(s)), true));
  vi.spyOn(process.stderr, "write").mockImplementation((s) => ((err += String(s)), true));
  const program = new Command();
  registerReview(program);
  program.parse(["review", ...args], { from: "user" });
  const code = process.exitCode;
  vi.restoreAllMocks();
  return { code, out, err };
}

describe("review · an incomplete scan never crashes and never passes as clean", () => {
  it("walks a folder link loop once", () => {
    mkdirSync(join(dir, "src"));
    symlinkSync(dir, join(dir, "src", "loop"));
    symlinkSync(join(dir, "self.ts"), join(dir, "self.ts"));
    writeFileSync(join(dir, "src", "webhook.ts"), BAD, "utf8");
    const res = reviewTool({ path: dir });
    expect(res.findings.map((f) => f.file)).toEqual([join(dir, "src", "webhook.ts")]);
    expect(res.skipped).toEqual([]);
  });

  it.skipIf(isRoot)("keeps the other findings when one folder is unreadable, and names that folder", () => {
    const locked = join(dir, "locked");
    mkdirSync(locked);
    writeFileSync(join(dir, "webhook.ts"), BAD, "utf8");
    chmodSync(locked, 0o000);
    try {
      const res = reviewTool({ path: dir });
      expect(res.findings.map((f) => f.pitfallId)).toEqual(["P-04"]);
      expect(res.skipped).toEqual([locked]);
    } finally {
      chmodSync(locked, 0o700);
    }
  });

  it.skipIf(isRoot)("does not call an unreadable file clean", () => {
    const file = join(dir, "webhook.ts");
    writeFileSync(file, BAD, "utf8");
    chmodSync(file, 0o000);
    expect(reviewTool({ path: file })).toMatchObject({ clean: false, filesScanned: 0, skipped: [file] });
    const r = review(file);
    expect(r.code).toBe(1);
    expect(r.err).toContain(`could not read ${file}`);
  });

  it("does not call a folder with no JavaScript or TypeScript clean", () => {
    writeFileSync(join(dir, "app.py"), "print('hi')\n", "utf8");
    expect(reviewTool({ path: dir })).toMatchObject({ clean: false, count: 0, filesScanned: 0 });
    const r = review(dir, "--json");
    expect(r.code).toBe(1);
    expect(JSON.parse(r.out)).toEqual([]);
    expect(r.err).toMatch(/no JavaScript or TypeScript file was scanned/);
  });

  it("still calls a fully read, correct file clean", () => {
    writeFileSync(join(dir, "ok.ts"), "const raw = await req.text();\n", "utf8");
    expect(reviewTool({ path: dir })).toMatchObject({ clean: true, filesScanned: 1, skipped: [] });
    expect(review(dir, "--json").code).toBe(0);
  });
});
