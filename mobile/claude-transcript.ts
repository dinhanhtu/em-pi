// Claude Code transcript lines to the shared Entry kinds. One assistant block per line:
// text becomes a message, tool_use a tool line, thinking is left out.

import { parseChildId } from "./claude-subagents.ts";
import type { Entry, LineParser } from "./transcript.ts";

const LIMITS = { user: 4000, assistant: 4000, tool: 160, result: 600, marker: 80 } as const;

function clip(kind: Entry["kind"], text: string): Pick<Entry, "text" | "truncated"> {
  const max = LIMITS[kind];
  return text.length > max ? { text: text.slice(0, max), truncated: true } : { text };
}

type Block = { type?: string; text?: string; name?: string; input?: Record<string, unknown>; content?: unknown; source?: { type?: string; data?: unknown } };
type Line = { type?: string; uuid?: string; timestamp?: string; isMeta?: boolean; isSidechain?: boolean; message?: { content?: unknown } };

function toolSummary(name: string, input: Record<string, unknown> = {}): string {
  const main = input.command ?? input.file_path ?? input.path ?? input.pattern ?? input.url ?? input.query ?? input.description ?? Object.values(input)[0];
  return `${name}: ${typeof main === "string" ? main : JSON.stringify(main ?? "")}`.replace(/\s+/g, " ");
}

const base64Image = (b: Block): string | null => (b.type === "image" && b.source?.type === "base64" && typeof b.source.data === "string" ? b.source.data : null);

/** Base64 image data in document order: user image blocks, then those inside tool results. The image route indexes into this list. */
export function listImages(content: unknown): string[] {
  if (!Array.isArray(content)) return [];
  return (content as Block[]).flatMap((b) => {
    const own = base64Image(b);
    if (own) return [own];
    return b.type === "tool_result" && Array.isArray(b.content) ? (b.content as Block[]).flatMap((x) => base64Image(x) ?? []) : [];
  });
}

const imageUrl = (sessionId: string, uuid: string, n: number): string => `/api/sessions/${sessionId}/images/${uuid}/${n}`;

function resultText(content: unknown): string {
  if (typeof content === "string") return content;
  if (Array.isArray(content)) return content.map((b: Block) => (b.type === "text" ? b.text ?? "" : "")).join("\n");
  return "";
}

// Harness-injected user turns (command echoes, reminders) start with a tag, not the person's words.
const injected = (text: string): boolean => text.trimStart().startsWith("<");

/** `ownSidechain`: the file is a sub-agent's own transcript, where every line is a sidechain line and all of them belong. */
export function renderClaudeEntry(obj: Line, sessionId = "", ownSidechain = false): Entry[] {
  const id = obj.uuid ?? "";
  const ts = obj.timestamp ?? "";
  const out: Entry[] = [];
  const push = (kind: Entry["kind"], text: string, tool?: string, images: string[] = []): void => {
    if (!text.trim() && images.length === 0) return;
    out.push({ id: `${id}:${out.length}`, ts, kind, ...(tool ? { tool } : {}), ...clip(kind, text.trim()), ...(images.length ? { images } : {}) });
  };
  let seen = 0; // images already given to earlier blocks of this line
  const take = (count: number): string[] => {
    const urls = Array.from({ length: count }, (_, i) => imageUrl(sessionId, id, seen + i));
    seen += count;
    return urls;
  };
  if (obj.isSidechain && !ownSidechain) return out; // a sub-agent's turns are not the main conversation
  const content = obj.message?.content;
  if (obj.type === "user" && !obj.isMeta) {
    if (typeof content === "string") {
      if (!injected(content)) push("user", content);
    } else if (Array.isArray(content)) {
      for (const b of content as Block[]) {
        if (b.type === "text" && b.text && !injected(b.text)) push("user", b.text);
        else if (base64Image(b)) push("user", "", undefined, take(1));
        else if (b.type === "tool_result") push("result", resultText(b.content), undefined, take(listImages([b]).length));
      }
    }
  } else if (obj.type === "assistant" && Array.isArray(content)) {
    for (const b of content as Block[]) {
      if (b.type === "text") push("assistant", b.text ?? "");
      else if (b.type === "tool_use" && b.name) push("tool", toolSummary(b.name, b.input), b.name);
    }
  } else if (obj.type === "system" && (obj as { subtype?: string }).subtype === "compact_boundary") {
    push("marker", "context compacted");
  }
  return out;
}

/** Line parser for one session file; `sessionId` is the file's id, which image URLs point back to. */
export const claudeLineParser = (sessionId: string): LineParser => (line) => {
  if (!line.startsWith("{")) return [];
  // Most lines are request blobs and attachments: skip them without parsing.
  if (!line.includes('"type":"user"') && !line.includes('"type":"assistant"') && !line.includes("compact_boundary")) return [];
  try {
    return renderClaudeEntry(JSON.parse(line) as Line, sessionId, parseChildId(sessionId) !== null);
  } catch {
    return [];
  }
};
