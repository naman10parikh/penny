// A brain search that failed must say so. It must not look like a search with no hits.
// Runs a copy of the server in a temp folder, so the real brain and logs are not used.

import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { spawn, type ChildProcess } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createServer, type AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const REPO = join(dirname(fileURLToPath(import.meta.url)), "..");
let dir: string;
let base: string;
let server: ChildProcess;

function freePort(): Promise<number> {
  return new Promise((res) => {
    const s = createServer();
    s.listen(0, "127.0.0.1", () => {
      const { port } = s.address() as AddressInfo;
      s.close(() => res(port));
    });
  });
}

async function search(q: string): Promise<{ hits: unknown[]; error?: string }> {
  const r = await fetch(`${base}/api/brain/search?q=${encodeURIComponent(q)}`);
  return (await r.json()) as { hits: unknown[]; error?: string };
}

beforeAll(async () => {
  dir = mkdtempSync(join(tmpdir(), "penny-cockpit-error-"));
  mkdirSync(join(dir, "src", "cockpit"), { recursive: true });
  mkdirSync(join(dir, "scripts"));
  mkdirSync(join(dir, "brain"));
  const script = join(dir, "src", "cockpit", "server.mjs");
  copyFileSync(join(REPO, "src", "cockpit", "server.mjs"), script);
  copyFileSync(join(REPO, "scripts", "memory-search.sh"), join(dir, "scripts", "memory-search.sh"));
  writeFileSync(join(dir, "brain", "NOTE.md"), "idempotency\n");
  const port = await freePort();
  base = `http://127.0.0.1:${port}`;
  server = spawn(process.execPath, [script], {
    env: { ...process.env, PENNY_COCKPIT_PORT: String(port) },
    stdio: ["ignore", "pipe", "ignore"],
  });
  await new Promise<void>((res, rej) => {
    server.stdout?.once("data", () => res());
    server.once("exit", () => rej(new Error("cockpit exited before it was ready")));
  });
});

afterAll(() => {
  server?.kill("SIGKILL");
  rmSync(dir, { recursive: true, force: true });
});

describe("cockpit brain search failures", () => {
  it("reports an error when the search script exits non-zero", async () => {
    const body = await search("--limit");
    expect(body.error).toMatch(/brain search failed/);
  });

  it("reports no error for a hit or for a real miss", async () => {
    const hit = await search("idempotency");
    expect(hit.error).toBeUndefined();
    expect(hit.hits).toHaveLength(1);
    const miss = await search("absent");
    expect(miss.error).toBeUndefined();
    expect(miss.hits).toHaveLength(0);
  });
});
