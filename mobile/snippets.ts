// Saved snippets: short messages kept to send to an agent with a tap. Stored on the server, so every device has the same
// ones. The first run starts with a few; after that the file is the user's own and is never refilled.

import { randomUUID } from "node:crypto";
import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { CONFIG_DIR } from "./auth.ts";

export interface Snippet {
  id: string;
  text: string;
  project?: string; // kept for one project (a pane's folder name); absent: shown everywhere
}

export const MAX_SNIPPETS = 50;
export const MAX_TEXT = 2000;

export const STARTERS = [
  "continue",
  "yes",
  "run the tests",
  "commit and push",
  "logwork 8h for this project",
  "check the new srs on sharepoint",
  "update daily report for today, create new file if needed",
];

/** The text of a snippet from a request body, or null when it is empty or not text. Line breaks are kept. */
export function parseText(body: unknown): string | null {
  const text = (body as { text?: unknown } | null)?.text;
  if (typeof text !== "string") return null;
  const t = text.replace(/\r\n?/g, "\n").trim();
  return t && t.length <= MAX_TEXT ? t : null;
}

/** A request body's project: a name to scope to, null to clear the scope, undefined when the body says nothing about it. */
export function parseProject(body: unknown): string | null | undefined {
  const p = (body as { project?: unknown } | null)?.project;
  if (p === undefined) return undefined;
  if (typeof p !== "string") return null;
  const t = p.trim();
  return t ? t.slice(0, 100) : null;
}

export class SnippetStore {
  private rows: Snippet[] | null = null;

  constructor(private readonly file = join(CONFIG_DIR, "snippets.json")) {}

  private load(): Snippet[] {
    if (this.rows) return this.rows;
    try {
      const parsed = JSON.parse(readFileSync(this.file, "utf8")) as Snippet[];
      this.rows = Array.isArray(parsed) ? parsed.filter((s) => typeof s?.id === "string" && typeof s.text === "string") : [];
    } catch (err) {
      const missing = (err as NodeJS.ErrnoException).code === "ENOENT";
      this.rows = missing ? STARTERS.map((text) => ({ id: randomUUID().slice(0, 8), text })) : [];
    }
    return this.rows;
  }

  private save(): void {
    mkdirSync(dirname(this.file), { recursive: true });
    const tmp = `${this.file}.${process.pid}.tmp`;
    writeFileSync(tmp, JSON.stringify(this.rows, null, 2), { mode: 0o600 });
    renameSync(tmp, this.file);
  }

  list(): Snippet[] {
    return this.load();
  }

  /** The new snippet goes last; null when the list is full. */
  add(text: string, project?: string | null): Snippet | null {
    const rows = this.load();
    if (rows.length >= MAX_SNIPPETS) return null;
    const s: Snippet = { id: randomUUID().slice(0, 8), text, ...(project ? { project } : {}) };
    rows.push(s);
    this.save();
    return s;
  }

  /** `project`: undefined keeps the scope, null makes the snippet global. */
  edit(id: string, text: string, project?: string | null): Snippet | null {
    const s = this.load().find((r) => r.id === id);
    if (!s) return null;
    s.text = text;
    if (project === null) delete s.project;
    else if (project !== undefined) s.project = project;
    this.save();
    return s;
  }

  /** Moves one place up (-1) or down (1), or to the top; false when there is no such snippet or it is already at that end. */
  move(id: string, by: -1 | 1 | "top"): boolean {
    const rows = this.load();
    const i = rows.findIndex((r) => r.id === id);
    const j = by === "top" ? 0 : i + by;
    if (i < 0 || j < 0 || j >= rows.length || i === j) return false;
    if (by === "top") rows.unshift(...rows.splice(i, 1));
    else [rows[i], rows[j]] = [rows[j]!, rows[i]!];
    this.save();
    return true;
  }

  remove(id: string): boolean {
    const rows = this.load();
    const i = rows.findIndex((r) => r.id === id);
    if (i < 0) return false;
    rows.splice(i, 1);
    this.save();
    return true;
  }
}

let shared: SnippetStore | null = null;
export const snippets = (): SnippetStore => (shared ??= new SnippetStore());
/** Swaps the shared store (tests, or a different config directory). */
export const useSnippets = (store: SnippetStore | null): void => {
  shared = store;
};
