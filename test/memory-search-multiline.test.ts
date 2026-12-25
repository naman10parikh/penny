// scripts/memory-search.sh must search every line of a multi-line question, not only the first.
// Runs a copy of the script over a small temp brain, so the real notes cannot change the result.

import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { spawnSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const REPO = join(dirname(fileURLToPath(import.meta.url)), "..");
let dir: string;

function search(query: string): string {
  const r = spawnSync("bash", [join(dir, "scripts", "memory-search.sh"), query], { encoding: "utf8" });
  expect(r.status).toBe(0);
  return r.stdout;
}

beforeAll(() => {
  dir = mkdtempSync(join(tmpdir(), "penny-search-lines-"));
  mkdirSync(join(dir, "scripts"));
  mkdirSync(join(dir, "brain"));
  copyFileSync(join(REPO, "scripts", "memory-search.sh"), join(dir, "scripts", "memory-search.sh"));
  writeFileSync(join(dir, "brain", "NOTE.md"), "# Note\n\nUse one idempotency key.\n");
});

afterAll(() => {
  rmSync(dir, { recursive: true, force: true });
});

describe("memory-search.sh multi-line questions", () => {
  it("finds a word on the second line", () => {
    expect(search("Context:\nidempotency")).toContain("[1] brain/NOTE.md");
  });

  it("finds a word after a blank first line", () => {
    expect(search("\nidempotency\n")).toContain("[1] brain/NOTE.md");
  });

  it("still splits a one-line question on spaces", () => {
    expect(search("absent idempotency")).toContain("[1] brain/NOTE.md");
  });
});
