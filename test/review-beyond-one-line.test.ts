// Regression: each detector saw one line only, so it missed or misread code that spans several lines.

import { describe, it, expect } from "vitest";
import { scanText } from "../src/review/scan.js";

const hits = (id: string, code: string[]) =>
  scanText("webhook.ts", code.join("\n"))
    .filter((f) => f.pitfallId === id)
    .map((f) => f.line);

describe("review · P-04 in Express (P-04 / S-03)", () => {
  const handler = [
    'app.post("/webhook", (req, res) => {',
    "  const event = stripe.webhooks.constructEvent(",
    "    req.body,",
    "    sig,",
    "    secret,",
    "  );",
    "});",
  ];

  it("flags express.json() when req.body goes to constructEvent", () => {
    expect(hits("P-04", ["const app = express();", "app.use(express.json());", ...handler])).toEqual([2]);
  });

  it("trusts a raw parser, and a handler whose parser is in another file", () => {
    expect(hits("P-04", ['app.use("/webhook", express.raw({ type: "*/*" }));', "app.use(express.json());", ...handler])).toEqual([]);
    expect(hits("P-04", ['app.use("/webhook", bodyParser.raw({ type: "*/*" }));', "app.use(bodyParser.json());", ...handler])).toEqual([]);
    expect(hits("P-04", handler)).toEqual([]);
  });
});

describe("review · P-08 and the backing meter (P-08 / S-09)", () => {
  it("accepts a metered price that names its meter", () => {
    expect(hits("P-08", ["const recurring = { interval: 'month', usage_type: 'metered', meter: m.id };"])).toEqual([]);
    expect(hits("P-08", ["const recurring = {", "  usage_type: 'metered',", "  meter: m.id,", "};"])).toEqual([]);
  });

  it("still flags a metered price without one, even beside a price that has one", () => {
    expect(
      hits("P-08", ["const a = { usage_type: 'metered', meter: m.id };", "const b = { usage_type: 'metered' }; // no meter"]),
    ).toEqual([2]);
  });
});

describe("review · P-16 looks at the object that is read (P-16 / S-17)", () => {
  it("accepts an item-level read through a variable", () => {
    expect(hits("P-16", ["const first = sub.items.data[0];", "const end = first.current_period_end;"])).toEqual([]);
    expect(hits("P-16", ["for (const si of sub.items.data) {", "  ends.push(si.current_period_end);", "}"])).toEqual([]);
  });

  it("flags a top-level read, whatever the result is called", () => {
    expect(hits("P-16", ["const itemEnd = sub.current_period_end;"])).toEqual([1]);
  });

  it.each([
    "const sub = await stripe.subscriptions.create({ customer, items: [{ price }] });",
    "const sub = await stripe.subscriptions.update(id, { items: [{ id: old.items.data[0].id, price }] });",
    "const sub = subs.data.find((s) => s.items.data[0].price.id === price);",
  ])("still flags a subscription whose declaration only mentions items: %s", (declaration) => {
    expect(hits("P-16", [declaration, "const end = sub.current_period_end;"])).toEqual([2]);
  });
});

describe("review · P-18 in a multi-line catch block (P-18 / O-01)", () => {
  const charge = (options: string, inCatch: string) => [
    "async function pay() {",
    "  try {",
    `    await stripe.paymentIntents.create(params${options});`,
    "  } catch (err) {",
    `    ${inCatch}`,
    "  }",
    "}",
  ];

  it("flags a blind retry", () => {
    expect(hits("P-18", charge("", "return retryCharge(params);"))).toEqual([4]);
  });

  it("accepts a retry with an idempotency key, or after looking the payment up", () => {
    expect(hits("P-18", charge(", { idempotencyKey }", "return retryCharge(params);"))).toEqual([]);
    expect(
      hits("P-18", charge("", "const pi = await stripe.paymentIntents.retrieve(id); if (pi.status !== 'succeeded') return retryCharge(params);")),
    ).toEqual([]);
  });

  it("accepts a catch that does not retry", () => {
    expect(hits("P-18", charge("", "throw err; // Stripe's retry() runs it again"))).toEqual([]);
    expect(hits("P-18", charge("", "throw new PaymentError(err, isRetryable(err));"))).toEqual([]);
  });
});
