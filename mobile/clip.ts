// How much of a message the transcript view keeps. A long message is cut so a page stays small; an export asks for
// the whole text instead, for the lines it parses in one synchronous call.

import type { Entry } from "./transcript.ts";

const LIMITS = { user: 4000, assistant: 4000, tool: 160, result: 600, marker: 80 } as const;
let whole = false;

export function clip(kind: Entry["kind"], text: string): Pick<Entry, "text" | "truncated"> {
  const max = LIMITS[kind];
  return !whole && text.length > max ? { text: text.slice(0, max), truncated: true } : { text };
}

/** Parses with `parse` without cutting any text. Synchronous, so no other parse can run while it is on. */
export function unclipped<T>(parse: () => T): T {
  whole = true;
  try {
    return parse();
  } finally {
    whole = false;
  }
}
