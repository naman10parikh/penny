// The 21-pitfall review ruleset. Each rule has a code-level detector (a regex over file text)
// for the statically-detectable subset of KNOWN-PITFALLS — the ones with a grep-able signature.
// Pitfalls that are runtime/ops-only (P-11 reporting, P-19 payout holds, P-12/P-13 3DS latency)
// are NOT statically detectable and are intentionally omitted from the scanner (a review reflex
// note, not a false grep). Every finding cites the brain ref (anti-slop gate).

export type Severity = "high" | "medium" | "low";

export interface PitfallRule {
  readonly pitfallId: string;
  readonly brainRef: string;
  readonly severity: Severity;
  /** human-readable description of the trap */
  readonly title: string;
  /** the fix penny prescribes */
  readonly fix: string;
  /** the rule runs only on a file whose path or text matches this; no hint means every file */
  readonly fileHint?: RegExp;
  /** detector: returns true if the line is a hit. `source` is the whole file with its comment lines blanked; the
   *  line starts at `at` in it. `text` is the file as written. */
  readonly detect: (line: string, source: string, at: number, text: string) => boolean;
}

/** The text without its comments. Strings stay as they are. */
function dropComments(text: string): string {
  return text.replace(
    /("(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|`(?:\\.|[^`\\])*`)|\/\/.*|\/\*[\s\S]*?\*\//g,
    "$1",
  );
}

/** The text inside the innermost braces around `at`, or the whole source when there are none. */
function blockAround(source: string, at: number): string {
  let start = at;
  for (let depth = 0; start > 0; start -= 1) {
    const c = source[start - 1];
    if (c === "}") depth += 1;
    else if (c === "{" && depth-- === 0) break;
  }
  let end = at;
  for (let depth = 0; end < source.length; end += 1) {
    const c = source[end];
    if (c === "{") depth += 1;
    else if (c === "}" && depth-- === 0) break;
  }
  return source.slice(start, end);
}

/** Does the file (joined) read raw bytes anywhere? Used to suppress the P-04 false-positive
 *  when a handler already does the right thing. */
export function readsRawBody(source: string): boolean {
  // Drop comments first: `// TODO: use req.text()` reads nothing. Strings are kept, so "/hooks/*" opens no comment.
  const fileText = dropComments(source);
  if (/req\.text\(\)|express\.raw|bodyParser\.raw|(?<![.\w])raw\(\{|bodyParser:\s*false|await\s+request\.text\(\)/.test(fileText)) return true;
  // The name alone proves nothing: `rawBody = await req.json()` is parsed JSON, the P-04 bug itself, and so is `rawBody = JSON.stringify(body)`.
  return /rawBody/.test(fileText) && !/\brawBody\b[^=;\n]*=(?![=>])[^;\n]*(\b(req|request)\.json\(\)|JSON\.stringify\()/.test(fileText);
}

export const RULES: readonly PitfallRule[] = [
  {
    pitfallId: "P-04",
    brainRef: "P-04 / S-03",
    severity: "high",
    title: "Webhook body parsed/reserialized before constructEvent — HMAC will not byte-match",
    fix: "Read RAW bytes (req.text() / express.raw), disable the body parser on the route; pass the raw string to constructEvent.",
    fileHint: /webhook|constructEvent|signature/i,
    // `req.json()` / `request.json()` / JSON.parse on the body in a webhook context.
    detect: (line, source) =>
      /\b(req|request)\.json\(\)/.test(line) ||
      /JSON\.parse\([^)]*body/.test(line) ||
      // Express: the JSON parser has already run when req.body reaches constructEvent.
      (/\b(express|bodyParser)\.json\(/.test(dropComments(line)) &&
        /constructEvent(Async)?\(\s*(JSON\.stringify\(\s*)?(req|request)\.body\b/.test(dropComments(source))),
  },
  {
    pitfallId: "P-08",
    brainRef: "P-08 / S-09",
    severity: "high",
    title: "Dead usage-records API (createUsageRecord) — removed since Basil",
    fix: "Use Meters + v1/billing/meter_events; metered prices require a backing Meter.",
    // A metered price is fine when the same object names its meter.
    detect: (line, source, at) => /createUsageRecord/.test(line) ||
      (/usage_type:\s*['"]metered['"]/.test(line) &&
        !/\bmeter['"]?\s*([:,]|$)/.test(dropComments(blockAround(source, at + line.indexOf("usage_type"))))),
  },
  {
    pitfallId: "P-14",
    brainRef: "P-14 / S-15",
    severity: "high",
    title: "Entitlement keyed off raw subscription.status === 'active' (grace-period abuse)",
    fix: "Key entitlement off YOUR derived paid-through date, never the raw status string.",
    // In billing code any object may hold the subscription; elsewhere `user.status` is not this pitfall.
    fileHint: /subscri|sub\b|stripe|billing|entitle/i,
    // `!==` is the same gate written as a guard clause: `if (sub.status !== 'active') return deny();`
    detect: (line) => /\.status\s*[!=]==?\s*['"]active['"]/.test(line),
  },
  {
    pitfallId: "P-16",
    brainRef: "P-16 / S-17",
    severity: "high",
    title: "Reads subscription.current_period_end (moved to the item level at Basil → undefined/NaN)",
    fix: "Read subscription.items.data[0].current_period_end; own a CI shape-contract test pinned to your API version.",
    // The top-level field access (not the item-level path). The object that is read decides, not other words on the line.
    detect: (line, source) => {
      if (/subscription\.current_period_end/.test(line)) return true;
      if (!/\bcurrent_period_end\b/.test(line) || /\bitems\b/.test(line)) return false;
      const owner = /(\w+)(?:\([^()]*\)|\[[^\]]*\]|[?!])*\.current_period_end\b/.exec(line)?.[1];
      if (!owner) return !/item/.test(line);
      if (/item/i.test(owner)) return false;
      // After `const first = sub.items.data[0]`, first.current_period_end is the item-level read.
      // No `{` or `=` in between: items.data inside an argument object or a callback says nothing about the result.
      const declared = `\\b(?:const|let|var)\\s+\\[?${owner}\\]?\\s*(?::[^=;\\n]*)?(?:=|of\\b)\\s*`;
      return !new RegExp(`${declared}[^;\\n{=]*(?:\\.items[?!]*\\.data\\b|\\bitems\\[)`).test(source);
    },
  },
  {
    pitfallId: "P-18",
    brainRef: "P-18 / O-01",
    severity: "medium",
    title: "Treats a non-2xx as 'no money moved' (a 500 may have charged)",
    fix: "On a non-2xx, reconcile by idempotency key / re-query before retrying — never assume the charge didn't happen.",
    // retry-on-error without an idempotency key in the same line/area.
    detect: (line, source, at, text) => {
      if (/catch[\s\S]*retry/i.test(line) && !/idempotency/i.test(line)) return true;
      // The usual form: a retry call on a later line of the catch block, in code that moves money.
      const open = /\bcatch\b[^{;]*\{/.exec(line);
      if (!open) return false;
      const body = dropComments(blockAround(source, at + open.index + open[0].length));
      return (
        /\bretry(?!able)\w*\(/i.test(body) &&
        // Looking the payment up first is the prescribed fix.
        !/reconcil|\.(retrieve|search|list)\(/i.test(body) &&
        !/idempotency/i.test(dropComments(blockAround(source, at + open.index))) &&
        /stripe|payment|charge|invoice|refund|checkout|subscri/i.test(text)
      );
    },
  },
  {
    pitfallId: "P-15",
    brainRef: "P-15 / S-16",
    severity: "medium",
    title: "Price created without an explicit tax_behavior (multi-currency exclusive↔inclusive flip)",
    fix: "Set tax_behavior explicitly per price/currency (USD/CAD exclusive, others inclusive); assert it in a test.",
    // creating a price/recurring without tax_behavior on the same construct is hard to detect
    // per-line; flag explicit default-tax reliance.
    detect: (line) => /tax_behavior:\s*['"]?(default|unspecified)\b/.test(line),
  },
  {
    pitfallId: "P-05",
    brainRef: "P-05",
    severity: "low",
    title: "Idempotency key that is not per-operation / may be reused across param sets",
    fix: "Use a UUID v4 per logical operation; don't reuse a key across different params; don't retry past the 24h window.",
    // A fixed string of any length is reused on every call. `'order-' + id` is not fixed.
    detect: (line) => /idempotencyKey:\s*['"][a-zA-Z0-9_-]+['"](?!\s*\+)/.test(line),
  },
];
