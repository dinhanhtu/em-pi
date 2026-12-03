// Text out of agy's step protobuf. The schema is not published; the field numbers used by
// agy-history.ts were read off real steps. Strings are length-delimited fields whose bytes are
// valid UTF-8 without control characters; anything else is tried as a nested message.

import { fields, sub } from "./agy-usage.ts";

const ANSI = /\x1b\[[0-9;?]*[ -/]*[@-~]/g;
/** File URIs, image types and agy's screenshot copies describe a step's content but are not it. */
const REFERENCE = /^file:\/\/\S+$|^image\/[\w.+-]+$|\.tempmediaStorage\//;
const utf8 = new TextDecoder("utf-8", { fatal: true });

export function asText(b: Uint8Array): string | null {
  try {
    const s = utf8.decode(b);
    return /[\x00-\x08\x0e-\x1a\x1c-\x1f]/.test(s) ? null : s; // tab, newlines and ESC (terminal colour) are text
  } catch {
    return null;
  }
}

/** The message at a field path, e.g. at(buf, 5, 4) is field 4 inside field 5. */
export function at(buf: Uint8Array, ...path: number[]): Uint8Array | null {
  let cur: Uint8Array | null = buf;
  for (const f of path) {
    if (!cur) return null;
    try {
      cur = sub(cur, f);
    } catch {
      return null;
    }
  }
  return cur;
}

/** Every value of a repeated field, each as raw bytes. */
export function all(buf: Uint8Array, field: number): Uint8Array[] {
  const out: Uint8Array[] = [];
  try {
    for (const x of fields(buf)) if (x.f === field && x.b) out.push(x.b);
  } catch {
    // The values read before the damage stand.
  }
  return out;
}

/** The first string value of a field inside the message at `path`, or "". */
export function str(buf: Uint8Array, field: number, ...path: number[]): string {
  const m = path.length ? at(buf, ...path) : buf;
  const b = m && all(m, field)[0];
  return (b && asText(b)) || "";
}

function parses(b: Uint8Array): boolean {
  try {
    let n = 0;
    for (const _ of fields(b)) n++;
    return n > 0;
  } catch {
    return false;
  }
}

/** Every string leaf under a message, in order. A field that parses as a message is descended into. */
export function leaves(buf: Uint8Array, out: string[] = [], depth = 0): string[] {
  if (depth > 12) return out;
  try {
    for (const x of fields(buf)) {
      if (!x.b || !x.b.length) continue;
      if (parses(x.b)) leaves(x.b, out, depth + 1);
      else {
        const s = asText(x.b);
        if (s && s.trim()) out.push(s);
      }
    }
  } catch {
    // Keep what was read.
  }
  return out;
}

/** The readable result of a step: the one dominant string (command output, file contents) or the leaves joined (a listing). */
export function resultText(buf: Uint8Array): string {
  const ls = [...new Set(leaves(buf).map((s) => s.replace(ANSI, "").replace(/\r\n?/g, "\n")).filter((s) => !REFERENCE.test(s)))];
  const kept = ls.filter((s) => !ls.some((o) => o !== s && o.includes(s)));
  if (!kept.length) return "";
  const total = kept.reduce((n, s) => n + s.length, 0);
  const big = kept.reduce((a, b) => (b.length > a.length ? b : a));
  return big.length * 2 >= total ? big : kept.join("\n");
}

/** The readable result of a tool step: its type-specific field is the first one after the shared header (field 5). */
export function stepResult(payload: Uint8Array): string {
  try {
    for (const x of fields(payload)) if (x.b && x.f !== 5) return resultText(x.b);
  } catch {
    // A damaged step has no result.
  }
  return "";
}
