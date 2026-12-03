// agy transcript JSONL parser for brain/<id>/.system_generated/logs/transcript.jsonl.
// Produces the same Entry kind set as the omp parser so the same pager + UI handles both.

import { isMediaPath, mediaUrl } from "./agy-media.ts";
import { tempMediaIndex } from "./agy-tempmedia.ts";
import type { Entry, LineParser } from "./transcript.ts";

const LIMITS = { user: 4000, assistant: 4000, tool: 160, result: 600, marker: 80 } as const;

export function clip(kind: Entry["kind"], text: string): Pick<Entry, "text" | "truncated"> {
  const max = LIMITS[kind];
  return text.length > max ? { text: text.slice(0, max), truncated: true } : { text };
}

// GENERIC content begins with one or two "Created At: ...\nCompleted At: ...\n" pairs; strip them.
function stripGenericHeader(content: string): string {
  let s = content;
  for (let i = 0; i < 4; i++) {
    if (s.startsWith("Created At:") || s.startsWith("Completed At:")) {
      const nl = s.indexOf("\n");
      s = nl >= 0 ? s.slice(nl + 1) : "";
    } else break;
  }
  return s;
}

// agy args are often JSON-encoded strings: `"\"/path/file.ts\""` → `/path/file.ts`.
function unwrapArg(v: unknown): string {
  if (typeof v !== "string") return JSON.stringify(v ?? "");
  try {
    const inner = JSON.parse(v);
    if (typeof inner === "string") return inner;
  } catch {}
  return v;
}

/** Paths listed under "The user has uploaded N image(s):" in a user step's metadata. */
function uploadedImages(raw: string): string[] {
  const at = raw.indexOf("has uploaded");
  if (at < 0) return [];
  return [...raw.slice(at).matchAll(/^- (\/.+)$/gm)].map((m) => m[1]!.trim());
}

type AgyToolCall = { name: string; args: Record<string, unknown> };

type AgyStep = {
  step_index?: number;
  type?: string;
  created_at?: string;
  content?: string;
  tool_calls?: AgyToolCall[];
};

export function agySummary(name: string, args: Record<string, unknown>): string {
  // Prefer the most informative arg in priority order.
  const main = args.Path ?? args.CommandLine ?? args.Query ?? args.Url ?? args.url ?? args.path ?? args.Content;
  if (main !== undefined) return `${name}: ${unwrapArg(main)}`.replace(/\s+/g, " ");
  const first = Object.values(args)[0];
  return `${name}: ${first !== undefined ? unwrapArg(first) : ""}`.replace(/\s+/g, " ");
}

export function renderAgyEntry(obj: AgyStep, conversationId = "", copies: string[] = []): Entry[] {
  const idx = obj.step_index ?? 0;
  const ts = obj.created_at ?? "";
  const make = (n: number, kind: Entry["kind"], text: string, tool?: string, images: string[] = []): Entry => ({
    id: `${idx}:${n}`,
    ts,
    kind,
    ...(tool ? { tool } : {}),
    ...clip(kind, text),
    ...(images.length ? { images } : {}),
  });
  const urls = (paths: string[]): string[] => paths.filter((p) => isMediaPath(conversationId, p)).map((p) => mediaUrl(conversationId, p));

  switch (obj.type) {
    case "USER_INPUT": {
      const raw = obj.content ?? "";
      const m = raw.match(/<USER_REQUEST>\n?([\s\S]*?)\n?<\/USER_REQUEST>/);
      const text = (m ? m[1]! : raw).trim();
      const images = urls(uploadedImages(raw));
      return text || images.length ? [make(0, "user", text, undefined, images)] : [];
    }
    case "PLANNER_RESPONSE": {
      const out: Entry[] = [];
      const content = (obj.content ?? "").trim();
      if (content) out.push(make(0, "assistant", content));
      (obj.tool_calls ?? []).forEach((tc, i) => {
        // A viewed screenshot is shown under the call that opened it.
        const viewed = tc.name === "view_file" && tc.args?.AbsolutePath !== undefined ? urls([unwrapArg(tc.args.AbsolutePath)]) : [];
        out.push(make(i + 1, "tool", agySummary(tc.name, tc.args ?? {}), tc.name, viewed));
      });
      // Browser screenshots agy copied during this step go under its first line.
      const shots = urls(copies);
      const first = out.find((e) => e.kind === "tool") ?? out[0];
      if (first && shots.length) first.images = [...(first.images ?? []), ...shots];
      return out;
    }
    case "VIEW_FILE": {
      const shots = urls(copies);
      return shots.length ? [make(0, "result", "viewed image", "view_file", shots)] : [];
    }
    case "GENERIC": {
      const text = stripGenericHeader(obj.content ?? "").trim();
      const shots = urls(copies);
      return text || shots.length ? [make(0, "result", text, undefined, shots)] : [];
    }
    case "CHECKPOINT":
      return [make(0, "marker", "context compacted")];
    case "SYSTEM_MESSAGE":
    default:
      return [];
  }
}

/** Line parser for one conversation; its id is what image URLs point back to. */
export const agyLineParser = (conversationId: string): LineParser => (line) => {
  if (!line.startsWith("{")) return [];
  try {
    const step = JSON.parse(line) as AgyStep;
    return renderAgyEntry(step, conversationId, tempMediaIndex(conversationId).get(step.step_index ?? -1));
  } catch {
    return [];
  }
};
