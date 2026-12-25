// Regression: P-04 and P-14 used to fire in files that have nothing to do with webhooks or billing.

import { describe, it, expect } from "vitest";
import { scanText } from "../src/review/scan.js";

const ids = (file: string, text: string) => scanText(file, text).map((f) => f.pitfallId);

describe("review · P-04 needs webhook code (P-04 / S-03)", () => {
  const route = "const body = await req.json();\nreturn Response.json(await createUser(body));";

  it("does not flag req.json() in an ordinary route", () => {
    expect(ids("src/app/api/users/route.ts", route)).toEqual([]);
  });

  it("still flags it when the path or the text says webhook", () => {
    expect(ids("src/app/api/webhooks/route.ts", route)).toEqual(["P-04"]);
    expect(ids("route.ts", 'const body = await req.json();\nconst sig = req.headers.get("stripe-signature");')).toEqual(["P-04"]);
  });
});

describe("review · P-14 needs billing code (P-14 / S-15)", () => {
  it("does not flag the status of an unrelated object", () => {
    expect(ids("users.ts", 'if (user.status === "active") showProfile(user);')).toEqual([]);
  });

  it("still flags a subscription, whatever the variable is called", () => {
    expect(ids("access.ts", 'if (userSub.status === "active") grant();')).toEqual(["P-14"]);
    expect(
      ids("access.ts", 'const s = await stripe.subscriptions.retrieve(id);\nif (s.status === "active") grant();'),
    ).toEqual(["P-14"]);
  });
});
