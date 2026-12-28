// The review scanner. Walks a path (file or directory), applies the pitfall ruleset line by
// line, and returns findings { pitfallId, file, line, severity, fix, brainRef }. Pure over the
// filesystem read — so the eval/test cluster can assert findings against fixtures/bad-webhook.ts.

import { readFileSync, readdirSync, realpathSync, statSync } from "node:fs";
import { join, extname } from "node:path";
import { RULES, readsRawBody } from "./rules.js";

export interface Finding {
  readonly pitfallId: string;
  readonly brainRef: string;
  readonly severity: "high" | "medium" | "low";
  readonly file: string;
  readonly line: number;
  readonly title: string;
  readonly fix: string;
}

const SCANNABLE_EXT = new Set([".ts", ".tsx", ".mts", ".cts", ".js", ".jsx", ".mjs", ".cjs"]);

/** Recursively collect scannable source files under `path` (or just the file if it is one).
 *  A path that cannot be read goes into `skipped`; `seen` holds the real folders already walked. */
function collectFiles(path: string, skipped: string[], seen: Set<string>): string[] {
  let entries: string[];
  try {
    const st = statSync(path, { throwIfNoEntry: false });
    if (!st) return []; // a broken symlink has no file behind it: skip, don't crash the scan
    if (st.isFile()) return SCANNABLE_EXT.has(extname(path)) ? [path] : [];
    if (!st.isDirectory()) return []; // a socket or a pipe holds no source
    const real = realpathSync(path);
    if (seen.has(real)) return []; // a symlink back to a folder already walked
    seen.add(real);
    entries = readdirSync(path);
  } catch (e) {
    // A symlink that points at itself has no file behind it either.
    if ((e as NodeJS.ErrnoException).code !== "ELOOP") skipped.push(path);
    return [];
  }
  const out: string[] = [];
  for (const entry of entries) {
    if (entry === "node_modules" || entry === "dist" || entry.startsWith(".")) continue;
    out.push(...collectFiles(join(path, entry), skipped, seen));
  }
  return out;
}

/** Blank the comments that start a line, and keep every line break so line numbers stay right.
 *  A comment after code stays: cutting at any `//` could hide real code behind a URL or a regex. */
function blankCommentLines(text: string): string {
  return text.replace(
    /^([^\S\n]*\{?)(\/\/.*|\/\*[\s\S]*?\*\/)/gm,
    (_match, start: string, comment: string) => start + comment.replace(/[^\n]/g, ""),
  );
}

/** Scan a single file's text, returning findings. */
export function scanText(file: string, text: string): Finding[] {
  const findings: Finding[] = [];
  const rawBodyOk = readsRawBody(text);
  const rules = RULES.filter((r) => !r.fileHint || r.fileHint.test(`${file}\n${text}`));
  const code = blankCommentLines(text);
  const lines = code.split("\n");

  let next = 0; // where the next line starts in code
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    const at = next;
    next += line.length + 1;
    for (const rule of rules) {
      // Suppress the P-04 false-positive: if the file already reads raw bytes, a stray
      // .json() elsewhere is not the webhook footgun.
      if (rule.pitfallId === "P-04" && rawBodyOk) continue;
      if (rule.detect(line, code, at, text)) {
        findings.push({
          pitfallId: rule.pitfallId,
          brainRef: rule.brainRef,
          severity: rule.severity,
          file,
          line: i + 1,
          title: rule.title,
          fix: rule.fix,
        });
      }
    }
  }
  return findings;
}

export interface ScanResult {
  readonly findings: Finding[];
  /** files that were read and checked; 0 means the scan proves nothing */
  readonly filesScanned: number;
  /** files and folders that could not be read */
  readonly skipped: string[];
}

/** Scan a path (file or dir) and say how much of it was really read. */
export function scanTree(path: string): ScanResult {
  const skipped: string[] = [];
  const files = collectFiles(path, skipped, new Set());
  const findings: Finding[] = [];
  let filesScanned = 0;
  for (const file of files) {
    let text: string;
    try {
      text = readFileSync(file, "utf8");
    } catch {
      skipped.push(file); // unreadable file — report it, don't crash the scan
      continue;
    }
    filesScanned += 1;
    findings.push(...scanText(file, text));
  }
  return { findings, filesScanned, skipped };
}

/** Scan a path (file or dir). Returns all findings across all scannable files. */
export function scanPath(path: string): Finding[] {
  return scanTree(path).findings;
}
