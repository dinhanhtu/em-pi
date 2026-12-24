// What the person really types, read from omp's session logs, so the training phrasing is theirs and not a model's guess
// at it. Only single-line messages that look typed by hand are kept: a log also holds pasted reports and git output
// under the same role.

import { createReadStream, existsSync, readdirSync } from "node:fs";
import { homedir } from "node:os";
import { basename, join } from "node:path";
import { createInterface } from "node:readline";

export interface Typed {
  text: string;
  /** The folder the session ran in. */
  project: string;
}

export function looksTyped(text: string): boolean {
  if (text.includes("\n") || text.length < 8 || text.length > 140) return false;
  if (/[`{}|<>]|\[Image #|^[0-9a-f]{7,}\b|\b(?:feat|fix)\(/.test(text)) return false;
  // Typed messages start lower-case or in Vietnamese; reports and commit subjects start with a capital or a sign.
  return /^[a-zà-ỹ]/.test(text);
}

export function defaultSessionsDir(): string {
  return join(homedir(), ".omp/agent/sessions");
}

export async function typedMessages(dir = defaultSessionsDir()): Promise<Typed[]> {
  if (!existsSync(dir)) return [];
  const seen = new Set<string>();
  const out: Typed[] = [];
  for (const folder of readdirSync(dir, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name)) {
    for (const file of readdirSync(join(dir, folder)).filter((f) => f.endsWith(".jsonl"))) {
      let project = basename(folder.replace(/-/g, "/"));
      const lines = createInterface({ input: createReadStream(join(dir, folder, file)), crlfDelay: Infinity });
      for await (const line of lines) {
        if (line.startsWith('{"type":"session"')) project = basename((JSON.parse(line) as { cwd?: string }).cwd ?? project);
        if (!line.includes('"role":"user"')) continue;
        const parts = (JSON.parse(line) as { message?: { role?: string; content?: unknown } }).message;
        if (parts?.role !== "user" || !Array.isArray(parts.content)) continue;
        const text = parts.content.filter((c): c is { type: string; text: string } => c?.type === "text" && typeof c.text === "string").map((c) => c.text).join(" ").trim();
        if (looksTyped(text) && !seen.has(text)) {
          seen.add(text);
          out.push({ text, project });
        }
      }
    }
  }
  return out;
}
