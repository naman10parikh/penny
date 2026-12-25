// `penny webhook listen` must not report success when the `stripe` process it wraps is killed.
// A fake `stripe` on PATH stands in for the real one, so nothing reaches the network.

import { describe, it, expect } from "vitest";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const REPO = join(dirname(fileURLToPath(import.meta.url)), "..");
const TSX = join(REPO, "node_modules", ".bin", "tsx");
const CLI = join(REPO, "src", "cli", "index.ts");

function listenWith(onListen: string): number | null {
  const dir = mkdtempSync(join(tmpdir(), "penny-fake-stripe-"));
  try {
    const script = ["#!/bin/sh", 'if [ "$1" = "--version" ]; then exit 0; fi', onListen, ""].join("\n");
    writeFileSync(join(dir, "stripe"), script, { mode: 0o755 });
    const r = spawnSync(TSX, [CLI, "webhook", "listen"], {
      cwd: REPO,
      encoding: "utf8",
      env: { ...process.env, PATH: `${dir}:${process.env.PATH ?? ""}` },
    });
    return r.status;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

describe("penny webhook listen exit code", () => {
  it("exits 1 when stripe is killed by a signal", () => {
    expect(listenWith("kill -9 $$")).toBe(1);
  });

  it("exits 0 when stripe ends cleanly", () => {
    expect(listenWith("exit 0")).toBe(0);
  });
});
