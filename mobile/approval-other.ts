// The permission dialogs of Gemini CLI and opencode, read from the pane the way approval.ts reads omp's and Claude Code's.
// Their layouts come from the programs' own source (Gemini's ToolConfirmationMessage, opencode's permission prompt), not from
// a screen captured live.

import { createHash } from "node:crypto";
import type { Approval } from "./approval.ts";

export const MAX_DETAIL = 4000;
const DETAIL_ROWS = 40;

/** What the panel shows of a dialog's text; when it is cut, it says so, so a command seen only in part does not look complete. */
export function clip(full: string): string {
  return full.length <= MAX_DETAIL ? full : `${full.slice(0, MAX_DETAIL)}\n… ${full.length - MAX_DETAIL} more characters not shown. Open the pane to read all of it.`;
}
const cell = (line: string) => line.replace(/^\s*[│┃|]/, "").replace(/[│┃|]\s*$/, "").trim();
const idOf = (a: string, b: string) => createHash("sha1").update(`${a}\n${b}`).digest("hex").slice(0, 12);

/**
 * Gemini CLI: a question ("Allow execution of: 'ls'?", "Apply this change?") above numbered rows, "1. Allow once" to a
 * last "No, suggest changes (esc)". Its list takes a digit as the answer, so these are "numbered" like Claude Code's.
 */
export function parseGemini(lines: string[]): { at: number; end: number; approval: Approval } | null {
  const rows = lines.map(cell);
  const ROW = /^([●○>❯›]?)\s*(\d+)\.\s+(\S.*)$/;
  const first = rows.findLastIndex((r) => /^[●○>❯›]?\s*1\.\s+Allow\b/i.test(r));
  if (first < 0) return null;
  const options: string[] = [];
  let cursor = 0;
  let end = first;
  for (let i = first; i < rows.length; i++) {
    const m = ROW.exec(rows[i]!);
    if (!m || Number(m[2]) !== options.length + 1) break;
    if (m[1] === "●") cursor = options.length;
    options.push(m[3]!);
    end = i;
  }
  if (options.length < 2 || !/^no\b/i.test(options.at(-1)!)) return null;
  let q = first - 1;
  while (q >= 0 && !rows[q]) q--;
  if (q < 0 || !rows[q]!.endsWith("?")) return null;
  const question = rows[q]!;
  const body: string[] = [];
  for (let i = q - 1; i >= 0 && body.length < DETAIL_ROWS && !/^[╭╰┌└]/.test(rows[i]!); i--) if (rows[i]) body.unshift(rows[i]!);
  const full = body.join("\n");
  return { at: q, end, approval: { kind: "numbered", question, id: idOf(question, full), tool: body[0] ?? "", detail: clip(full), options, cursor } };
}

/**
 * opencode: "Permission required", the tool and what it would do, then one row of buttons, Allow once / Allow always /
 * Reject. Only Allow once and Reject are offered: Allow always opens a second confirmation. Enter takes the highlighted
 * button, which starts on Allow once, and Esc rejects.
 */
export function parseOpencode(lines: string[]): { at: number; end: number; approval: Approval } | null {
  const rows = lines.map(cell);
  const at = rows.findLastIndex((r) => /^[^\p{L}\p{N}]*Permission required$/u.test(r));
  if (at < 0) return null;
  const end = rows.findIndex((r, i) => i > at && /Allow once\s+Allow always\s+Reject/.test(r));
  if (end < 0) return null;
  const body = rows.slice(at + 1, end).filter(Boolean);
  if (!body.length) return null;
  const tool = body[0]!.replace(/^[^\p{L}\p{N}]+/u, "");
  const full = body.slice(1).join("\n");
  return { at, end, approval: { kind: "buttons", question: `Allow ${tool}?`, id: idOf(tool, full), tool, detail: clip(full), options: ["Allow once", "Reject"], cursor: 0 } };
}
