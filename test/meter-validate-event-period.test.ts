// `penny meter validate-event` must use every bound it is given (S-09 / P-09).
// Runs the command in process, so it needs no build.

import { describe, it, expect, vi, afterEach } from "vitest";
import { Command } from "commander";
import { registerMeter } from "../src/cli/meter.js";

const NOW = "2026-06-01T02:00:00Z";
const PERIOD_START = "2026-06-01T00:00:00Z";
const BEFORE_START = "2026-05-31T23:00:00Z";
const IN_PERIOD = "2026-06-01T01:00:00Z";

/** Run the command and return the first exit code it asks for. */
function validateEvent(...args: string[]): number | undefined {
  vi.spyOn(process.stdout, "write").mockReturnValue(true);
  vi.spyOn(process.stderr, "write").mockReturnValue(true);
  const exit = vi.spyOn(process, "exit").mockImplementation(() => {
    throw new Error("exit");
  });
  const program = new Command();
  registerMeter(program);
  expect(() => program.parse(["node", "penny", "meter", "validate-event", ...args])).toThrow("exit");
  return exit.mock.calls[0]?.[0] as number | undefined;
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("penny meter validate-event period bounds", () => {
  it("rejects an event before a lone --period-start", () => {
    expect(validateEvent("--ts", BEFORE_START, "--now", NOW, "--period-start", PERIOD_START)).toBe(1);
  });

  it("rejects an event after a lone --period-end", () => {
    expect(validateEvent("--ts", IN_PERIOD, "--now", NOW, "--period-end", PERIOD_START)).toBe(1);
  });

  it("rejects a period or --now date that does not parse", () => {
    expect(validateEvent("--ts", IN_PERIOD, "--now", NOW, "--period-start", "junk", "--period-end", "junk")).toBe(1);
    vi.restoreAllMocks();
    expect(validateEvent("--ts", IN_PERIOD, "--now", "junk")).toBe(1);
  });

  it("still accepts an event inside the bound it is given", () => {
    expect(validateEvent("--ts", IN_PERIOD, "--now", NOW, "--period-start", PERIOD_START)).toBe(0);
  });
});
