// Regression: a variable NAMED rawBody that holds parsed JSON must not silence the P-04 finding (S-03).

import { describe, it, expect } from "vitest";
import { scanText } from "../src/review/scan.js";

const p04 = (text: string) => scanText("webhook.ts", text).filter((f) => f.pitfallId === "P-04");

describe("review · P-04 is not silenced by the name rawBody (P-04 / S-03)", () => {
  it("flags rawBody = await req.json()", () => {
    const found = p04(
      [
        "export async function POST(req) {",
        "  const rawBody = await req.json();",
        "  return stripe.webhooks.constructEvent(JSON.stringify(rawBody), sig, secret);",
        "}",
      ].join("\n"),
    );
    expect(found.map((f) => f.line)).toEqual([2]);
  });

  it("flags rawBody = JSON.stringify(await request.json())", () => {
    expect(p04("const rawBody: string = JSON.stringify(await request.json());")).toHaveLength(1);
  });

  it("flags rawBody rebuilt from the parsed body on a later line", () => {
    const found = p04(
      [
        "const body = await req.json();",
        "const rawBody = JSON.stringify(body);",
        "const event = stripe.webhooks.constructEvent(rawBody, sig, secret);",
      ].join("\n"),
    );
    expect(found.map((f) => f.line)).toEqual([1]);
  });

  it("still trusts a file that reads the real raw body", () => {
    expect(p04("verify(req.rawBody);\nconst other = await req.json();")).toHaveLength(0);
    expect(p04("const rawBody = await req.text();\nconst other = await req.json();")).toHaveLength(0);
  });
});
