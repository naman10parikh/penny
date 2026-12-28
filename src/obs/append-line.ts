// The one way penny adds a line to an append-only JSONL file: the meter registry, the audit trail and the run log.

import { appendFileSync, closeSync, fstatSync, mkdirSync, openSync, readSync } from "node:fs";
import { dirname } from "node:path";

/** Append `entry` as one JSON line, and create the folder on first use. The file can end without a line break: an editor
 *  saved it that way, or a full disk cut the last line off. A line glued to that end is not JSON, and both would be
 *  lost, so start a new line first. */
export function appendLine(path: string, entry: object): void {
  mkdirSync(dirname(path), { recursive: true });
  const fd = openSync(path, "a+");
  try {
    const last = Buffer.from("\n");
    const { size } = fstatSync(fd);
    if (size > 0) readSync(fd, last, 0, 1, size - 1);
    const start = last.toString() === "\n" ? "" : "\n";
    appendFileSync(fd, start + JSON.stringify(entry) + "\n", "utf8");
  } finally {
    closeSync(fd);
  }
}
