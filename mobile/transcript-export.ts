// A session's conversation as Markdown, for copying or saving: what you and the agent said, in full (the view cuts
// long messages), without tool calls and results. Read from the newest message back until the byte budget is spent,
// so a huge session exports its latest part instead of nothing.

import { unclipped } from "./clip.ts";
import type { Entry, LineParser } from "./transcript.ts";

export const DEFAULT_EXPORT_BYTES = 2_000_000;
export const MAX_EXPORT_BYTES = 64_000_000;

export type ReadBack = (before: number | undefined) => Promise<{ entries: Entry[]; cursor: number | null }>;
export interface Exported {
  text: string;
  messages: number;
  complete: boolean; // false: older messages were left out to stay within the budget
}

const WHO: Partial<Record<Entry["kind"], string>> = { user: "You", assistant: "Agent" };

const when = (ts: string): string => {
  const d = new Date(ts);
  return Number.isNaN(d.getTime()) ? "" : ` · ${d.toISOString().slice(0, 16).replace("T", " ")} UTC`;
};

export const block = (e: Entry): string => `### ${WHO[e.kind]}${when(e.ts)}\n\n${e.text.trim()}\n`;

/** `read` returns the page before a cursor (the newest when absent), parsed without cutting text; the export stops once `maxBytes` of text are in. */
export async function exportMarkdown(read: ReadBack, title: string, project: string, maxBytes = DEFAULT_EXPORT_BYTES): Promise<Exported> {
  const budget = Math.min(Math.max(Math.trunc(maxBytes) || DEFAULT_EXPORT_BYTES, 1000), MAX_EXPORT_BYTES);
  const newestFirst: string[] = [];
  let bytes = 0;
  let complete = true;
  let cursor: number | undefined;
  pages: for (;;) {
    const page = await read(cursor);
    const blocks = page.entries.filter((e) => WHO[e.kind] && e.text.trim()).map(block);
    for (let i = blocks.length - 1; i >= 0; i--) {
      if (bytes + blocks[i]!.length > budget && newestFirst.length) {
        complete = false;
        break pages;
      }
      newestFirst.push(blocks[i]!);
      bytes += blocks[i]!.length;
    }
    if (page.cursor === null) break;
    cursor = page.cursor;
  }
  const head = [`# ${title || "Session"}`, project && `Project: ${project}`, !complete && "Older messages are left out: this is the newest part of the session."].filter(Boolean).join("\n\n");
  return { text: `${head}\n\n${newestFirst.reverse().join("\n")}`, messages: newestFirst.length, complete };
}

/** A parser that keeps whole messages. */
export const whole = (parse: LineParser): LineParser => (line) => unclipped(() => parse(line));
