// Regression: a comment that warns against a pitfall was reported as the pitfall itself.

import { describe, it, expect } from "vitest";
import { scanText } from "../src/review/scan.js";

const GATE = "if (sub.status === 'active') grant();";
const hits = (text: string) => scanText("access.ts", text).map((f) => `${f.pitfallId}:${f.line}`);

describe("review · comment lines are not code", () => {
  it.each([
    "// never gate on sub.status === 'active'",
    "/**\n * Never gate on sub.status === 'active'.\n */",
    "  /* never\n     sub.status === 'active' */",
    "  {/* never sub.status === 'active' */}",
  ])("reports nothing for %j, and keeps the line number of the code below it", (comment) => {
    expect(hits(comment)).toEqual([]);
    expect(hits(`${comment}\n${GATE}`)).toEqual([`P-14:${comment.split("\n").length + 1}`]);
  });

  it.each([
    `/* gate */ ${GATE}`,
    `const url = "https://example.com"; ${GATE}`,
    `const glob = "/*"; ${GATE} // */`,
  ])("still reports real code on the same line: %j", (code) => {
    expect(hits(code)).toEqual(["P-14:1"]);
  });
});
