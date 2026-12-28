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

describe("review · a comment line does not hide or invent a finding in the code around it", () => {
  const PAY = [
    "export async function pay(p) {",
    "  try {",
    "    return await stripe.paymentIntents.create(p);",
    "  } catch (err) {",
    "    return retry(p);",
    "  }",
    "}",
  ].join("\n");
  const METERED = "const plan = {\n  usage_type: 'metered',\n  meter: m.id,\n};";

  it.each([
    "// Charges a card. The caller has already checked the cart.",
    "/**\n * Charges a card.\n */",
    "// Copyright Example Co.\n// Licensed under the MIT licence.",
  ])("still finds the blind retry below %j", (comment) => {
    expect(hits(PAY)).toEqual(["P-18:4"]);
    expect(hits(`${comment}\n${PAY}`)).toEqual([`P-18:${comment.split("\n").length + 4}`]);
  });

  it.each(["// }", "/* } */", "{/* } */}", "\xa0\xa0// } indented with non-breaking spaces"])("does not count the brace in %j", (comment) => {
    expect(hits(PAY.replace("    return retry", `${comment}\n    return retry`))).toEqual(["P-18:4"]);
    expect(hits(METERED.replace("  meter", `${comment}\n  meter`))).toEqual([]);
  });

  it("does not count a declaration that is commented out", () => {
    expect(hits("// const s = old.items.data[0];\nconst end = s.current_period_end;")).toEqual(["P-16:2"]);
  });

  it("still takes a comment as the sign that a file moves money", () => {
    expect(hits(`// Charge the card.\n${PAY.replace("stripe.paymentIntents.create", "gateway.post")}`)).toEqual(["P-18:5"]);
  });
});
