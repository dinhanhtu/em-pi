// omp asks before running a tool it was not told to trust ("Allow tool: bash"), and before something dangerous such as
// `rm -rf` ("Recursive force-remove?" with Yes / No). Both are on screen only, so this reads them from the pane: what is
// asked, what it would do, and the choices. Answering uses omp's own shortcuts where there are some (Ctrl+Q approves a tool
// call, Esc denies or cancels) and otherwise moves the cursor to the row and presses Enter.

import { createHash } from "node:crypto";

export interface Approval {
  /** "tool": the Allow tool dialog (Approve / session / Deny); "confirm": a yes-or-no question such as a recursive remove. */
  kind: "tool" | "confirm";
  /** What is being asked, as a question ("Allow bash?"). */
  question: string;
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
const DENY = /^(deny|no)\b/i;
const OPTION = /^(approve|deny|allow|always|reject)\b/i;
const MAX_DETAIL = 600;
const MAX_BELOW = 8; // non-empty lines allowed under a dialog: omp's separators and status lines

const cell = (line: string) => line.replace(/^\s*[│┃|]/, "").replace(/[│┃|]\s*$/, "").trim();

/** The approval dialog at the bottom of this screen, or null. */
export function parseApproval(screen: string): Approval | null {
  const lines = screen.split("\n");
  // A live dialog is drawn at the bottom, above the status lines only. The same words higher up are output scrolling by
  // (a command's result, a file being shown), and acting on that would press keys into nothing.
  const live = <T extends { at: number }>(found: T | null): T | null => {
    if (!found) return null;
    const end = lines.findIndex((l, i) => i > found.at && /^\s*[╰└]/.test(l));
    return end >= 0 && lines.slice(end + 1).filter((l) => l.trim()).length <= MAX_BELOW ? found : null;
  };
  const tool = live(parseTool(lines));
  // Whichever box is lower on the screen is the live one.
  const confirm = live(parseConfirm(lines));
  return tool && confirm ? (confirm.at > tool.at ? confirm.approval : tool.approval) : (tool?.approval ?? confirm?.approval ?? null);
}

/** omp's yes-or-no confirmation box: a titled box, a message, Yes and No rows, and a "navigate / select / cancel" footer. */
function parseConfirm(lines: string[]): { at: number; approval: Approval } | null {
  const at = lines.findLastIndex((l) => /^\s*[╭┌]─+ .+\?\s*─*[╮┐]?\s*$/.test(l));
  if (at < 0) return null;
  const title = lines[at]!.replace(/^\s*[╭┌]─+\s*/, "").replace(/\s*─*[╮┐]?\s*$/, "").trim();
  const inner: string[] = [];
  let closed = false;
  for (const l of lines.slice(at + 1)) {
    if (/^\s*[╰└]/.test(l)) {
      closed = true;
      break;
    }
    inner.push(cell(l));
  }
  const rows = inner.filter(Boolean);
  if (!closed || rows.length < 4 || !/navigate/i.test(rows.at(-1)!) || !/cancel/i.test(rows.at(-1)!)) return null;
  const label = (s: string) => s.replace(/^[^\p{L}\p{N}]+/u, "");
  const pick = rows.slice(-3, -1); // the last two rows before the footer: Yes, No
  if (!/^yes\b/i.test(label(pick[0]!)) || !/^no\b/i.test(label(pick[1]!))) return null;
  const detail = rows.slice(0, -3).filter((r) => !/^proceed\?$/i.test(r)).join("\n").slice(0, MAX_DETAIL);
  const options = pick.map(label);
  const marked = pick.findIndex((r) => /^[^\p{L}\p{N}\s]/u.test(r));
  const id = createHash("sha1").update(`${title}\n${detail}`).digest("hex").slice(0, 12);
  return { at, approval: { kind: "confirm", question: title, id, tool: title.replace(/\?$/, ""), detail, options, cursor: Math.max(0, marked) } };
}

function parseTool(lines: string[]): { at: number; approval: Approval } | null {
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
  return { at, approval: { kind: "tool", question: `Allow ${tool}?`, id, tool, detail, options, cursor: Math.max(0, marked) } };
}

/** The row a choice names: "approve" is the first, "deny" the one that says Deny; null when there is no such row. */
export function choiceIndex(a: Approval, choice: unknown): number | null {
  if (choice === "approve") return 0; // Approve, or Yes
  if (choice === "deny") {
    const i = a.options.findIndex((o) => DENY.test(o));
    return i < 0 ? null : i;
  }
  return typeof choice === "number" && Number.isInteger(choice) && choice >= 0 && choice < a.options.length ? choice : null;
}

/** Keys for that row: the shortcuts for approve (first row) and deny (Esc), else the cursor walked there from where it is. */
export function approvalKeys(a: Approval, choice: unknown): string[] | null {
  const i = choiceIndex(a, choice);
  if (i === null) return null;
  if (i === 0 && a.kind === "tool") return ["C-q"];
  if (DENY.test(a.options[i]!)) return ["Escape"]; // Deny, or No: Esc cancels either dialog
  return [...Array(Math.abs(i - a.cursor)).fill(i > a.cursor ? "Down" : "Up"), "Enter"];
}
