// Regression: the generated fulfill.ts marked an event as done before the work, and kept the mark when the
// work threw. Stripe's retry was then a no-op with a 200, so a paid order was never fulfilled (S-02 / O-02).
// This runs the generated code, with a test function in the place where the user's work goes.

import { describe, it, expect } from "vitest";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import ts from "typescript";
import { writeScaffold } from "../src/wire/scaffold.js";
import { loadSpec } from "../src/wire/spec.js";

type FulfillOnce = (eventId: string, eventType: string) => Promise<void>;

function generatedFulfill(work: (eventType: string) => void): FulfillOnce {
  const parsed = loadSpec(join(import.meta.dirname, "..", "examples", "saas-pro.json"));
  if (!parsed.ok) throw new Error(parsed.error);
  const dir = mkdtempSync(join(tmpdir(), "penny-fulfill-"));
  writeScaffold(parsed.spec, dir);
  const source = readFileSync(join(dir, "fulfill.ts"), "utf8");
  expect(source).toContain("void eventType;");
  const js = ts.transpileModule(source.replace("void eventType;", "work(eventType);"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const exports: { fulfillOnce?: FulfillOnce } = {};
  new Function("exports", "work", js)(exports, work);
  return exports.fulfillOnce!;
}

describe("generated fulfill.ts · a failed side-effect is retried (S-02 / O-02)", () => {
  it("runs the work again on Stripe's retry, then only once", async () => {
    let attempts = 0;
    let granted = 0;
    const fulfillOnce = generatedFulfill(() => {
      attempts += 1;
      if (attempts === 1) throw new Error("database timeout");
      granted += 1;
    });

    await expect(fulfillOnce("evt_1", "checkout.session.completed")).rejects.toThrow("database timeout");
    await fulfillOnce("evt_1", "checkout.session.completed"); // Stripe's retry
    expect(granted).toBe(1);
    await fulfillOnce("evt_1", "checkout.session.completed"); // a replay after success
    expect(granted).toBe(1);
  });
});
