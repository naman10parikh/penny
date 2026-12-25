// scripts/provision-webhook-secret.sh, run on a temp copy with stub `stripe` and `gh` commands.
// Nothing here reaches Stripe or GitHub, and every value is fake.

import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { spawnSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const REPO = join(dirname(fileURLToPath(import.meta.url)), "..");
const SCRIPT = "provision-webhook-secret.sh";

describe("provision-webhook-secret.sh", () => {
  let dir: string;

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), "penny-provision-"));
    mkdirSync(join(dir, "scripts"));
    mkdirSync(join(dir, "stubs"));
    copyFileSync(join(REPO, "scripts", SCRIPT), join(dir, "scripts", SCRIPT));
    writeFileSync(join(dir, "stubs", "stripe"), "#!/bin/sh\necho whsec_fake\n", { mode: 0o755 });
    writeFileSync(join(dir, "stubs", "gh"), '#!/bin/sh\ncat > "$GH_OUT"\n', { mode: 0o755 });
  });

  afterEach(() => {
    rmSync(dir, { recursive: true, force: true });
  });

  function provision(env: string): { status: number | null; env: string[]; sent: string } {
    const envFile = join(dir, ".env");
    const sentFile = join(dir, "gh-secret");
    writeFileSync(envFile, env);
    writeFileSync(sentFile, "");
    const r = spawnSync("bash", [join(dir, "scripts", SCRIPT)], {
      encoding: "utf8",
      env: { ...process.env, PATH: `${join(dir, "stubs")}:${process.env.PATH ?? ""}`, GH_OUT: sentFile },
    });
    return {
      status: r.status,
      env: readFileSync(envFile, "utf8").split("\n"),
      sent: readFileSync(sentFile, "utf8"),
    };
  }

  it("keeps the Stripe key whole when .env has no final newline", () => {
    const r = provision("STRIPE_SECRET_KEY=sk_test_fake");
    expect(r.status).toBe(0);
    expect(r.env).toContain("STRIPE_SECRET_KEY=sk_test_fake");
    expect(r.env).toContain("STRIPE_WEBHOOK_SECRET=whsec_fake");
    expect(r.sent).toBe("whsec_fake");
  });

  it("sends the real secret, not a blank placeholder line", () => {
    const r = provision("STRIPE_SECRET_KEY=sk_test_fake\nSTRIPE_WEBHOOK_SECRET=\n");
    expect(r.status).toBe(0);
    expect(r.sent).toBe("whsec_fake");
  });
});
