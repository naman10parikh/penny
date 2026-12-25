// A cockpit view whose data arrives late must not draw over the view the user opened after it.
// Runs the real app.js against a stub DOM ($0, no browser, no server).

import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";

const APP = readFileSync(new URL("../src/cockpit/public/app.js", import.meta.url), "utf8");
const flush = (): Promise<void> => new Promise((r) => setTimeout(r, 20));

function boot(routes: Record<string, unknown>) {
  const make = (view?: string): any => ({
    dataset: { view },
    innerHTML: "",
    value: "",
    on: {} as Record<string, () => void>,
    addEventListener(type: string, fn: () => void) {
      this.on[type] = fn;
    },
    setAttribute() {},
    querySelectorAll: () => [],
  });
  const els = new Map<string, any>();
  const byId = (id: string): any => {
    if (!els.has(id)) els.set(id, make());
    return els.get(id);
  };
  const nav = ["brain", "runs", "evals", "ask", "gaps"].map((v) => make(v));
  const document = { getElementById: byId, querySelectorAll: () => nav, addEventListener() {} };
  const fetch = async (url: string) => ({
    ok: true,
    status: 200,
    json: async () => routes[url.split("?")[0]] ?? {},
  });
  runInNewContext(APP, { document, fetch });
  return { byId, open: (view: string) => nav.find((b) => b.dataset.view === view).on.click() };
}

describe("cockpit navigation", () => {
  it("keeps the Ask page when the evals finish after the user left them", async () => {
    let finishEval: (v: unknown) => void = () => {};
    const app = boot({ "/api/eval": new Promise((r) => (finishEval = r)) });
    await flush();
    app.open("evals");
    await flush();
    app.open("ask");
    finishEval({ acceptance: { status: "wired" } });
    await flush();
    expect(app.byId("stage").innerHTML).toContain('id="ask-q"');
    expect(app.byId("stage").innerHTML).not.toContain("Eval Scores");
  });

  it("still draws the evals when the user waits for them", async () => {
    const app = boot({ "/api/eval": { acceptance: { status: "wired" } } });
    await flush();
    app.open("evals");
    await flush();
    expect(app.byId("stage").innerHTML).toContain("Eval Scores");
    expect(app.byId("stage").innerHTML).toContain("WIRED");
  });
});
