// Regression: a comment that mentions req.text() must not silence the P-04 finding (S-03).

import { describe, it, expect } from "vitest";
import { scanText } from "../src/review/scan.js";

const p04 = (text: string) => scanText("webhook.ts", text).filter((f) => f.pitfallId === "P-04");

describe("review · P-04 is not silenced by a comment (P-04 / S-03)", () => {
  it.each([
    "// TODO: switch to req.text()",
    "/**\n * Should use express.raw here.\n */",
    "/*\n  Should use express.raw here.\n*/",
  ])("flags req.json() under the comment %j", (comment) => {
    expect(p04(`${comment}\nconst body = await req.json();`)).toHaveLength(1);
  });

  it.each([
    "const raw = await req.text(); // RAW bytes",
    "  /* raw bytes */ const raw = await req.text();",
    'const url = "https://example.com"; const raw = await req.text();',
    'app.post("/hooks/*", express.raw({ type: "*/*" }), handler);',
  ])("still trusts real code that reads raw bytes: %j", (code) => {
    expect(p04(`${code}\nconst other = await req.json();`)).toHaveLength(0);
  });
});
