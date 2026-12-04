// omp asks before running a tool it was not told to trust ("Allow tool: bash"). The dialog is on screen only, so this reads it
// from the pane: which tool, what it would do, and the choices (Approve, Approve <tool> for this session, Deny). Answering
// uses omp's own shortcuts: Ctrl+Q approves, Esc denies, any other row by moving the cursor to it.

import { createHash } from "node:crypto";

export interface Approval {
  /** Changes when the dialog's tool or what it would do changes, so a tap on an old notification cannot answer a newer one. */
  id: string;
  tool: string;
  detail: string;
  options: string[];
  /** The row the cursor is on (the one with a symbol before its label). The list wraps, so Up cannot be used to find the top. */
  cursor: number;
}
export type ApprovalChoice = "approve" | "deny" | number;

const HEADER = /Allow tool:\s*(\S+)/;
const OPTION = /^(approve|deny|allow|always|reject)\b/i;
const MAX_DETAIL = 600;

const cell = (line: string) => line.replace(/^\s*[│┃|]/, "").replace(/[│┃|]\s*$/, "").trim();

/** The approval dialog at the bottom of this screen, or null. */
export function parseApproval(screen: string): Approval | null {
  const lines = screen.split("\n");
  const at = lines.findLastIndex((l) => HEADER.test(l));
  if (at < 0) return null;
  const tool = HEADER.exec(lines[at]!)![1]!;
  const body: string[] = [];
  let closed = false;
  for (const l of lines.slice(at + 1)) {
    if (/^\s*[├┝]/.test(l)) {
      closed = true;
      break;
    }
    if (/^\s*[╰└]/.test(l)) break;
    body.push(cell(l));
  }
  if (!closed) return null; // a half-drawn dialog: wait for the rest
  // The cursor sits on the first row as a symbol before its label, so rows are read after it.
  const label = (s: string) => s.replace(/^[^\p{L}\p{N}]+/u, "");
  let first = body.length;
  while (first > 0 && OPTION.test(label(body[first - 1]!))) first--;
  const rows = body.slice(first);
  const options = rows.map(label);
  if (options.length < 2) return null;
  const marked = rows.findIndex((r) => /^[^\p{L}\p{N}\s]/u.test(r));
  const detail = body.slice(0, first).filter(Boolean).join("\n").slice(0, MAX_DETAIL);
  const id = createHash("sha1").update(`${tool}\n${detail}`).digest("hex").slice(0, 12);
  return { id, tool, detail, options, cursor: Math.max(0, marked) };
}

/** The row a choice names: "approve" is the first, "deny" the one that says Deny; null when there is no such row. */
export function choiceIndex(a: Approval, choice: unknown): number | null {
  if (choice === "approve") return 0;
  if (choice === "deny") {
    const i = a.options.findIndex((o) => /^deny\b/i.test(o));
    return i < 0 ? null : i;
  }
  return typeof choice === "number" && Number.isInteger(choice) && choice >= 0 && choice < a.options.length ? choice : null;
}

/** Keys for that row: the shortcuts for approve (first row) and deny (Esc), else the cursor walked there from where it is. */
export function approvalKeys(a: Approval, choice: unknown): string[] | null {
  const i = choiceIndex(a, choice);
  if (i === null) return null;
  if (i === 0) return ["C-q"];
  if (/^deny\b/i.test(a.options[i]!)) return ["Escape"];
  return [...Array(Math.abs(i - a.cursor)).fill(i > a.cursor ? "Down" : "Up"), "Enter"];
}
