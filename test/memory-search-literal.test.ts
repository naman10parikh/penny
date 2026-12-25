// scripts/memory-search.sh must treat a query word as plain text, not as a regular expression.
// Runs a copy of the script over a small temp brain, so the real notes cannot change the result.

import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { spawnSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const REPO = join(dirname(fileURLToPath(import.meta.url)), "..");
const FIELD = "subscription.items.data[0].current_period_end";
let dir: string;

function search(query: string): string {
  const r = spawnSync("bash", [join(dir, "scripts", "memory-search.sh"), query], { encoding: "utf8" });
  expect(r.status).toBe(0);
  return r.stdout;
}

beforeAll(() => {
  dir = mkdtempSync(join(tmpdir(), "penny-search-"));
  mkdirSync(join(dir, "scripts"));
  mkdirSync(join(dir, "brain"));
  copyFileSync(join(REPO, "scripts", "memory-search.sh"), join(dir, "scripts", "memory-search.sh"));
  writeFileSync(join(dir, "brain", "NOTE.md"), `# Note\n\nThe field moved to ${FIELD}.\n`);
});

afterAll(() => {
  rmSync(dir, { recursive: true, force: true });
});

describe("memory-search.sh plain-text terms", () => {
  it("finds a field path with brackets and shows its line", () => {
    const out = search(FIELD);
    expect(out).toContain("[1] brain/NOTE.md");
    expect(out).toContain(`The field moved to ${FIELD}.`);
  });

  it("still finds a plain word and still reports a miss", () => {
    expect(search("moved")).toContain("[1] brain/NOTE.md");
    expect(search("absent")).toContain("No results found");
  });
});
