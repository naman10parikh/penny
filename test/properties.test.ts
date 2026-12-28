// Property tests: rules that must hold for every input, each checked on 1,200 generated inputs. The generator is seeded,
// so a failure repeats, and the message of a failure is the input that broke the rule.

import { describe, it, expect } from "vitest";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { scanText } from "../src/review/scan.js";
import { parseCap, parseExpiry, validateSptScope } from "../src/spt.js";
import { declaredMeterNames, recordMeter } from "../src/wire/meter-registry.js";
import { writeScaffold } from "../src/wire/scaffold.js";
import { loadSpec } from "../src/wire/spec.js";

/** Park and Miller's generator: small, and it gives the same numbers for the same seed. */
function generator(seed: number) {
  const next = (): number => (seed = (seed * 48271) % 2147483647) / 2147483647;
  const int = (min: number, max: number): number => min + Math.floor(next() * (max - min + 1));
  const pick = <T>(from: readonly T[]): T => from[int(0, from.length - 1)];
  return { int, pick };
}
type Generator = ReturnType<typeof generator>;

/** What someone typed, and what it means. Text that means nothing must be refused. */
type Typed = readonly [typed: string | number, meant: number | "refused"];
const refused = (typed: string | number): Typed => [typed, "refused"];

const RUNS = 1200;
const NOW = Date.UTC(2026, 11, 27);
const JUNK = ["junk", "Dec", "MART", "5", "at noon", "10:00 junk", "10:00-99", "мая", "日", "😀", "z".repeat(5000)];
const two = (n: number): string => String(n).padStart(2, "0");

function expiry({ int, pick }: Generator): Typed {
  const [y, m, d, h, min, zone] = [int(2028, 2099), int(0, 13), int(0, 32), int(0, 23), int(0, 59), int(0, 14)];
  const [day, at, time] = [`${y}-${two(m)}-${two(d)}`, `${two(h)}:${two(min)}`, Date.UTC(y, m - 1, d, h, min)];
  const exists = m > 0 && m < 13 && d > 0 && d <= new Date(Date.UTC(y, m, 0)).getUTCDate(); // 31 June does not
  const dates: Typed[] = [
    [day, Date.UTC(y, m - 1, d)],
    [`  ${day}T${at}Z\n`, time],
    [`${day}t${at}:59.5+${two(zone)}:30`, time + 59_500 - (zone * 60 + 30) * 60_000],
    [`${day} ${at}:00 -${two(zone)}00`, time + zone * 3_600_000],
  ];
  const inHindi = day.replace(/\d/g, (c) => "०१२३४५६७८९"[Number(c)]);
  const notDates = ["", "  ", inHindi, `${day}T${at}`, `${day} ${at}:00`, `${day}T1`, day + day, `${two(d)}/${two(m)}/${y}`, `${day} ${pick(JUNK)}`, `${y}-${two(m)} ${pick(JUNK)}`];
  const wrongUnits = [time / 1000, time * 1000, time * 1e6, -time, 0, Number.NaN, Infinity];
  const all = [...(exists ? dates : dates.map(([typed]) => refused(typed))), ...[...notDates, ...wrongUnits].map(refused)];
  return pick<Typed>([...all, [time, time], [String(time), time]]);
}

function cap({ int, pick }: Generator): Typed {
  const n = int(1, 10 ** int(1, 12));
  const texts = [`${n}.00`, `${n}.`, `${n}.5`, `$${n}`, `-${n}`, `${n} usd`, "", "0", "٥٠", "9".repeat(int(17, 400))];
  const numbers = [n + 0.5, -n, 0, 1e300, Number.NaN, Infinity]; // the MCP tool sends a number
  return pick<Typed>([[String(n), n], [` ${n} `, n], [n, n], ...[...texts, ...numbers].map(refused)]);
}

const CODE = [
  ["async function pay() {", "  try {", "    await stripe.refunds.create(p);", "  } catch (err) {", "    retry(p);", "  }", "}"],
  ["async function payOnce() {", "  try {", "    await pay(p, { idempotencyKey });", "  } catch (err) {", "    retry(p);", "  }", "}"],
  ["const plan = {", "  recurring: { usage_type: 'metered' },", "};"],
  ["const usage = {", "  usage_type: 'metered',", "  meter: m.id,", "};"],
  ["const body = await req.json();", "stripe.webhooks.constructEvent(JSON.stringify(body), sig, secret);"],
  ["if (sub.status === 'active') grant();", "const end = sub.current_period_end;"],
  ["const first = old.items.data[0];", "const until = first.current_period_end;"],
];
const DISTRACTING = ["const sub = old.items.data[0];", "meter: m.id,", "{ idempotencyKey }", "await req.text()", "retry(p);"];
const REMARKS = ["", "}", "if (ok) {", "it's `", "说明 😀", "x".repeat(1000), ...DISTRACTING];

describe("rules that hold for every input", () => {
  const checkToken = ([capTyped, cents]: Typed, [expiryTyped, moment]: Typed): void => {
    const capAmount = typeof capTyped === "string" ? parseCap(capTyped) : capTyped;
    const v = validateSptScope({ sellerId: "acct_1", agentId: "a1", now: NOW, capAmount, expiresAt: parseExpiry(expiryTyped) });
    const meant = cents === "refused" || moment === "refused" ? "refused" : [cents, moment];
    expect(v.ok ? [v.scope.capAmount, v.scope.expiresAt] : "refused", `cap "${capTyped}", expires "${expiryTyped}"`).toEqual(meant);
  };

  it("a spend token ends at exactly the moment that was typed, or it is refused (O-11)", () => {
    const g = generator(1);
    for (let i = 0; i < RUNS; i += 1) checkToken([4999, 4999], expiry(g));
  });

  it("a spend token is capped at exactly the whole number that was typed, or it is refused (O-11)", () => {
    const g = generator(2);
    for (let i = 0; i < RUNS; i += 1) checkToken(cap(g), [NOW + 1, NOW + 1]);
  });

  it("in billing code, a comment line changes no finding of the review, it only moves the line numbers", () => {
    const { int, pick } = generator(3);
    expect(scanText("billing.ts", CODE.flat().join("\n")).map((f) => f.pitfallId)).toEqual(["P-18", "P-08", "P-04", "P-14", "P-16"]);
    for (let i = 0; i < RUNS; i += 1) {
      const eol = pick(["\n", "\r\n"]);
      const find = (lines: string[]) => scanText("billing.ts", lines.join(eol)).map((f) => ({ id: f.pitfallId, line: f.line }));
      const code = Array.from({ length: int(1, 4) }, () => pick(CODE)).flat();
      const commented: string[] = [];
      const movedTo = code.map((line) => {
        while (int(0, 4) === 0) {
          const [pad, text] = [pick(["", "  ", "\t", "\xa0"]), pick(REMARKS)];
          commented.push(...pick([[`${pad}// ${text}`], [`${pad}/* ${text} */`], [`${pad}{/* ${text} */}`], ["/**", ` * ${text}`, " */"]]));
        }
        return commented.push(line); // the new length, which is this line's new number
      });
      expect(find(commented), commented.join("\n")).toEqual(find(code).map((f) => ({ ...f, line: movedTo[f.line - 1] })));
    }
  });

  it("a recorded meter is found again, and so is every meter before it, whatever the registry held (O-07 / P-10)", () => {
    const { int, pick } = generator(4);
    const file = join(mkdtempSync(join(tmpdir(), "penny-properties-")), "meters.json");
    const newName = (): string => pick(["api_calls", "用量", "😀", "\u{d83d}", "a\nb", '"', "__proto__", "x".repeat(97)]) + int(0, 999);
    for (let i = 0; i < RUNS; i += 1) {
      const lines = Array.from({ length: int(0, 3) }, () => pick([JSON.stringify({ name: newName() }), "null", "{", "", "用量"]));
      const whole = lines.join(pick(["\n", "\r\n"]));
      const held = pick([whole, `${whole}\n`, whole.slice(0, int(0, whole.length))]); // cut off anywhere
      writeFileSync(file, held, "utf8");
      const [before, name] = [declaredMeterNames(file), newName()];
      recordMeter({ name, aggregation: "sum", unit: "call" }, file);
      expect(declaredMeterNames(file), `${JSON.stringify(name)} after ${JSON.stringify(held)}`).toEqual(before.add(name));
    }
    rmSync(dirname(file), { recursive: true, force: true });
  });

  it("wire keeps every file that someone changed, and then writes nothing at all", () => {
    const { int, pick } = generator(5);
    const parsed = loadSpec(join(import.meta.dirname, "..", "examples", "saas-pro.json"));
    if (!parsed.ok) throw new Error(parsed.error);
    const root = mkdtempSync(join(tmpdir(), "penny-properties-"));
    const target = join(root, "billing");
    const names = writeScaffold(parsed.spec, target).files;
    const generated = names.map((name) => readFileSync(join(target, name), "utf8"));
    const held = (): (string | undefined)[] =>
      names.map((name) => (existsSync(join(target, name)) ? readFileSync(join(target, name), "utf8") : undefined));
    for (let i = 0; i < RUNS; i += 1) {
      rmSync(target, { recursive: true });
      const before = generated.map((text) => {
        const at = int(0, text.length);
        return pick([undefined, text, text, "", text.slice(0, at), `${text.slice(0, at)}grantAccess();${text.slice(at)}`, text.replaceAll("\n", "\r\n")]);
      });
      if (int(0, 3) > 0 || before.some((text) => text !== undefined)) mkdirSync(target);
      before.forEach((text, n) => text !== undefined && writeFileSync(join(target, names[n]), text));
      const mine = before.some((text, n) => text !== undefined && text !== generated[n]);
      if (mine) expect(() => writeScaffold(parsed.spec, target)).toThrow("Nothing was written");
      else writeScaffold(parsed.spec, target);
      expect(held(), JSON.stringify(before)).toEqual(mine ? before : generated);
    }
    rmSync(root, { recursive: true, force: true });
  });

  it("a spend token is locked to exactly the one seller that was typed, or it is refused (O-11)", () => {
    const { int, pick } = generator(6);
    const id = (): string => pick(["acct_", "seller-", "shop.example/", "用量"]) + int(0, 1e9);
    for (let i = 0; i < RUNS; i += 1) {
      const one = id();
      const many = [`${one},${id()}`, `${one} ${id()}`, `${one}\n${id()}`, `${one};${id()}`, `${one}|${id()}`, "*", `${one}*`, ` ${one}`, `${one}\t`, "", " "];
      const sellerId = pick([one, one, one, ...many]);
      const v = validateSptScope({ sellerId, agentId: "a1", now: NOW, capAmount: 1, expiresAt: NOW + 1 });
      expect(v.ok ? v.scope.sellerId : "refused", JSON.stringify(sellerId)).toBe(sellerId === one ? one : "refused");
    }
  });
});
