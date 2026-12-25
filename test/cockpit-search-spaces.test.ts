// The cockpit search must list a note whose file name has spaces, such as "MOC - penny.md".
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

beforeAll(async () => {
  dir = mkdtempSync(join(tmpdir(), "penny-cockpit-spaces-"));
  mkdirSync(join(dir, "src", "cockpit"), { recursive: true });
  mkdirSync(join(dir, "scripts"));
  mkdirSync(join(dir, "brain"));
  const script = join(dir, "src", "cockpit", "server.mjs");
  copyFileSync(join(REPO, "src", "cockpit", "server.mjs"), script);
  copyFileSync(join(REPO, "scripts", "memory-search.sh"), join(dir, "scripts", "memory-search.sh"));
  // The hub note has the word on more lines, so it ranks first.
  writeFileSync(join(dir, "brain", "MOC - penny.md"), "idempotency hub\nidempotency\nidempotency\n");
  writeFileSync(join(dir, "brain", "OPINIONS.md"), "idempotency opinion\n");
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

describe("cockpit search over file names with spaces", () => {
  it("lists the hub note with its own text", async () => {
    const r = await fetch(`${base}/api/brain/search?q=idempotency`);
    const body = (await r.json()) as { hits: { file: string; snippet: string }[] };
    expect(body.hits.map((h) => h.file)).toEqual(["brain/MOC - penny.md", "brain/OPINIONS.md"]);
    expect(body.hits[0]!.snippet).toContain("idempotency hub");
  });
});
