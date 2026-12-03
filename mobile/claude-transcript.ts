// Claude Code transcript lines to the shared Entry kinds. One assistant block per line:
// text becomes a message, tool_use a tool line, thinking is left out.

import type { Entry, LineParser } from "./transcript.ts";

const LIMITS = { user: 4000, assistant: 4000, tool: 160, result: 600, marker: 80 } as const;

function clip(kind: Entry["kind"], text: string): Pick<Entry, "text" | "truncated"> {
  const max = LIMITS[kind];
  return text.length > max ? { text: text.slice(0, max), truncated: true } : { text };
}

type Block = { type?: string; text?: string; name?: string; input?: Record<string, unknown>; content?: unknown };
type Line = { type?: string; uuid?: string; timestamp?: string; isMeta?: boolean; isSidechain?: boolean; message?: { content?: unknown } };

function toolSummary(name: string, input: Record<string, unknown> = {}): string {
  const main = input.command ?? input.file_path ?? input.path ?? input.pattern ?? input.url ?? input.query ?? input.description ?? Object.values(input)[0];
  return `${name}: ${typeof main === "string" ? main : JSON.stringify(main ?? "")}`.replace(/\s+/g, " ");
}

function resultText(content: unknown): string {
  if (typeof content === "string") return content;
  if (Array.isArray(content)) return content.map((b: Block) => (b.type === "text" ? b.text ?? "" : "")).join("\n");
  return "";
}

// Harness-injected user turns (command echoes, reminders) start with a tag, not the person's words.
const injected = (text: string): boolean => text.trimStart().startsWith("<");

export function renderClaudeEntry(obj: Line): Entry[] {
  const id = obj.uuid ?? "";
  const ts = obj.timestamp ?? "";
  const out: Entry[] = [];
  const push = (kind: Entry["kind"], text: string, tool?: string): void => {
    if (!text.trim()) return;
    out.push({ id: `${id}:${out.length}`, ts, kind, ...(tool ? { tool } : {}), ...clip(kind, text.trim()) });
  };
  if (obj.isSidechain) return out;
  const content = obj.message?.content;
  if (obj.type === "user" && !obj.isMeta) {
    if (typeof content === "string") {
      if (!injected(content)) push("user", content);
    } else if (Array.isArray(content)) {
      for (const b of content as Block[]) {
        if (b.type === "text" && b.text && !injected(b.text)) push("user", b.text);
        else if (b.type === "tool_result") push("result", resultText(b.content));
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

export const parseClaudeLine: LineParser = (line) => {
  if (!line.startsWith("{")) return [];
  // Most lines are request blobs and attachments: skip them without parsing.
  if (!line.includes('"type":"user"') && !line.includes('"type":"assistant"') && !line.includes("compact_boundary")) return [];
  try {
    return renderClaudeEntry(JSON.parse(line) as Line);
  } catch {
    return [];
  }
};
