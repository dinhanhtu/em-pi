// Backward-paged transcript reader for omp session JSONL files.
//
// A page is read from the end of the file (or from a cursor) in chunks, so a
// 150 MB session costs a few MB. The cursor is the byte offset of the first
// line a page consumed; the next older page reads everything before it.

import { open } from "node:fs/promises";
import { clip } from "./clip.ts";
import { editResultDiff, toolDiff } from "./tool-diff.ts";
import { withUploadImages } from "./upload-view.ts";

export interface Entry {
  id: string;
  ts: string;
  kind: "user" | "assistant" | "tool" | "result" | "marker";
  text: string;
  tool?: string;
  truncated?: boolean;
  images?: string[]; // URLs of images attached to the entry
  at?: number; // where its line starts in the session file: open the session there to see it first
  diff?: string; // a file-changing tool call: what it changed (see tool-diff.ts)
}

const CHUNK = 1024 * 1024;
const MAX_CHUNK = 32 * 1024 * 1024;
const MAX_SCAN = 64 * 1024 * 1024;

type Block = { type?: string; text?: unknown; name?: unknown; arguments?: unknown; data?: unknown };

function blocksText(content: unknown): string {
  if (typeof content === "string") return content;
  if (!Array.isArray(content)) return "";
  return (content as Block[])
    .map((b) => (b.type === "text" ? String(b.text ?? "") : b.type === "image" && !(typeof b.data === "string" && BLOB_REF.test(b.data)) ? "[image]" : ""))
    .filter(Boolean)
    .join("\n");
}

const BLOB_REF = /^blob:sha256:([0-9a-f]{64})$/;

/** URLs of omp blob-store images in a message; inline (non-blob) images stay a text placeholder. */
function blobImages(content: unknown): string[] {
  if (!Array.isArray(content)) return [];
  return (content as Block[]).flatMap((b) => {
    const hash = b.type === "image" && typeof b.data === "string" ? BLOB_REF.exec(b.data)?.[1] : undefined;
    return hash ? [`/api/blobs/${hash}`] : [];
  });
}

function toolSummary(b: Block): string {
  const args = (b.arguments ?? {}) as Record<string, unknown>;
  const main = args.command ?? args.path ?? args.pattern ?? args.query ?? args.url ?? args.description;
  return `${String(b.name ?? "tool")}: ${typeof main === "string" ? main : JSON.stringify(args)}`.replace(/\s+/g, " ");
}

/** One JSONL object to zero or more entries; thinking blocks are dropped. */
export function renderEntry(obj: Record<string, unknown>): Entry[] {
  const id = String(obj.id ?? "");
  const ts = String(obj.timestamp ?? "");
  if (obj.type === "compaction") return [{ id, ts, kind: "marker", text: "context compacted" }];
  if (obj.type !== "message") return [];
  const m = (obj.message ?? {}) as { role?: string; content?: unknown; toolName?: string; isError?: boolean; details?: unknown };
  const make = (n: number, kind: Entry["kind"], text: string, tool?: string): Entry => ({
    id: `${id}:${n}`, ts, kind, ...(tool ? { tool } : {}), ...clip(kind, text),
  });
  if (m.role === "user") {
    const text = blocksText(m.content);
    const images = blobImages(m.content);
    return text || images.length ? [{ ...make(0, "user", text), ...(images.length ? { images } : {}) }] : [];
  }
  if (m.role === "toolResult") {
    const changed = m.toolName === "edit" && !m.isError ? editResultDiff(m.details) : null;
    if (changed) return [{ ...make(0, "result", changed.summary, "edit"), diff: changed.diff }];
    const text = blocksText(m.content);
    const images = blobImages(m.content);
    return [{ ...make(0, "result", m.isError ? `error: ${text}` : text, m.toolName), ...(images.length ? { images } : {}) }];
  }
  if (m.role !== "assistant") return [];
  if (typeof m.content === "string") return m.content ? [make(0, "assistant", m.content)] : [];
  const out: Entry[] = [];
  (Array.isArray(m.content) ? (m.content as Block[]) : []).forEach((b, i) => {
    if (b.type === "text" && String(b.text ?? "").trim()) out.push(make(i, "assistant", String(b.text)));
    else if (b.type === "toolCall") {
      const changed = toolDiff(String(b.name ?? ""), (b.arguments ?? {}) as Record<string, unknown>);
      out.push(changed ? { ...make(i, "tool", changed.summary, String(b.name)), diff: changed.diff } : make(i, "tool", toolSummary(b), String(b.name ?? "")));
    }
  });
  return out;
}

export type LineParser = (line: string) => Entry[];

export function parseLine(line: string): Entry[] {
  // Skip usage/custom lines without parsing them: they dominate the file.
  if (!line.startsWith('{"type":"message"') && !line.startsWith('{"type":"compaction"')) return [];
  try {
    return renderEntry(JSON.parse(line) as Record<string, unknown>);
  } catch {
    return [];
  }
}

export const pageSize = (limit: number): number => Math.min(Math.max(Math.trunc(limit) || 40, 1), 100);

export async function readPage(file: string, before?: number, limit = 40, lineParser: LineParser = parseLine): Promise<{ entries: Entry[]; cursor: number | null }> {
  const want = pageSize(limit);
  const fh = await open(file, "r");
  try {
    const size = (await fh.stat()).size;
    // `hi` always sits on a line boundary: [hi, size) is already consumed or returned.
    let hi = Math.min(Math.max(before ?? size, 0), size);
    let chunk = CHUNK;
    let scanned = 0;
    const pages: Entry[][] = [];
    let count = 0;
    while (hi > 0 && scanned < MAX_SCAN) {
      const start = Math.max(0, hi - chunk);
      const buf = Buffer.alloc(hi - start);
      await fh.read(buf, 0, buf.length, start);
      scanned += buf.length;
      const firstNl = start > 0 ? buf.indexOf(10) : -1;
      // No newline, or only the final byte: the line is longer than the chunk, read more before it.
      if (start > 0 && (firstNl < 0 || firstNl === buf.length - 1)) {
        if (chunk >= MAX_CHUNK) return { entries: pages.reverse().flat(), cursor: start }; // one line over 32 MB: step past it
        chunk *= 2;
        continue;
      }
      const bodyStart = start > 0 ? firstNl + 1 : 0; // bytes before it are the tail of a line that began earlier
      const lines: { at: number; text: string }[] = [];
      for (let from = bodyStart; from < buf.length; ) {
        const nl = buf.indexOf(10, from);
        const to = nl < 0 ? buf.length : nl;
        if (to > from) lines.push({ at: start + from, text: buf.toString("utf8", from, to) });
        from = to + 1;
      }
      for (let i = lines.length - 1; i >= 0; i--) {
        const got = lineParser(lines[i]!.text);
        for (const e of got) withUploadImages(Object.assign(e, { at: lines[i]!.at }));
        if (got.length) {
          pages.push(got);
          count += got.length;
        }
        if (count >= want) return { entries: pages.reverse().flat(), cursor: lines[i]!.at };
      }
      hi = start + bodyStart;
    }
    return { entries: pages.reverse().flat(), cursor: hi > 0 ? hi : null };
  } finally {
    await fh.close();
  }
}
