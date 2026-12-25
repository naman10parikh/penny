// A meter is near-immutable (O-07 / P-10), so a blank unit or a padded name must be refused before it is recorded.
// Both faces are checked: the CLI in a subprocess and the MCP tool in this process, on a temp registry.

import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { meterCreateTool } from "../src/mcp/tools.js";

const REPO = join(dirname(fileURLToPath(import.meta.url)), "..");
const TSX = join(REPO, "node_modules", ".bin", "tsx");
const CLI = join(REPO, "src", "cli", "index.ts");

let dir: string;
let before: string | undefined;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "penny-meter-blank-"));
  before = process.env.PENNY_METER_REGISTRY;
  process.env.PENNY_METER_REGISTRY = join(dir, "meters.json");
});

afterEach(() => {
  if (before === undefined) delete process.env.PENNY_METER_REGISTRY;
  else process.env.PENNY_METER_REGISTRY = before;
  rmSync(dir, { recursive: true, force: true });
});

function create(name: string, agg: string, unit: string): number | null {
  return spawnSync(TSX, [CLI, "meter", "create", name, "--agg", agg, "--unit", unit], {
    cwd: REPO,
    encoding: "utf8",
    env: { ...process.env },
  }).status;
}

describe("meter create refuses a blank unit and a padded name (O-07 / P-10)", () => {
  it("CLI: a blank unit is refused, and the corrected command then works", () => {
    expect(create("api_calls", "sum", "")).toBe(1);
    expect(create("api_calls", "sum", "call")).toBe(0);
  });

  it("CLI: a trailing space does not get past the re-create refusal", () => {
    expect(create("api_calls", "sum", "call")).toBe(0);
    expect(create("api_calls ", "count", "call")).toBe(1);
  });

  it("MCP: the same two inputs are refused", () => {
    expect(meterCreateTool({ name: "tokens", aggregation: "sum", unit: " " }).ok).toBe(false);
    expect(meterCreateTool({ name: "tokens", aggregation: "sum", unit: "token" }).ok).toBe(true);
    expect(meterCreateTool({ name: "tokens ", aggregation: "count", unit: "token" }).ok).toBe(false);
  });
});
