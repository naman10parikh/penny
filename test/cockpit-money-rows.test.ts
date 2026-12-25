// The cockpit Run Log must highlight the run that wrote a money-action audit line. The audit line is
// written during the run and the run line at exit, so the two timestamps are not equal.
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

describe("cockpit run log", () => {
  it("highlights the issue-spt run and leaves other runs plain", async () => {
    const app = boot({
      "/api/runs": {
        total: 2,
        rows: [
          { ts: "2026-10-20T09:17:39.433Z", command: "issue-spt", model: "", durationMs: 9, exitCode: 0 },
          { ts: "2026-10-20T09:17:39.435Z", command: "meter", model: "", durationMs: 15, exitCode: 0 },
        ],
        audits: [{ ts: "2026-10-20T09:17:39.432Z", id: "83e1342a", action: "issue-spt", brainRef: "O-11 / S-13" }],
      },
    });
    app.open("runs");
    await flush();
    const table = app.byId("stage").innerHTML.split("<h3>All runs</h3>")[1] as string;
    const rows = table.split("<tr class=").slice(1);
    const spt = rows.find((r) => r.includes("<strong>issue-spt</strong>"));
    const meter = rows.find((r) => r.includes("<strong>meter</strong>"));
    expect(spt?.startsWith('"money"')).toBe(true);
    expect(meter?.startsWith('""')).toBe(true);
  });
});
