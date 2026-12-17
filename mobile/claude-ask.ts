// Claude Code choice menus (`AskUserQuestion`, plan implementation choices, "Review your answers"):
// reads the menu at the bottom of the screen (excluding Yes...No permission approvals, which belong
// to approval.ts) and works out the keys to pick an option, toggle checkboxes, or type "Other".

import { createHash } from "node:crypto";
import { parseApproval } from "./approval.ts";
import type { AskField, AskForm, AskOption, AskStep } from "./ask-form.ts";

const RULE = /^\s*[─╌━┄-]{8,}\s*$/;
const MAX_BELOW = 8;
const MAX_TYPED = 300;
const NUM = /^\s*([❯›>]?)\s*(?:(\[[ x✓✔×☐☑]\])\s*)?(\d+)\.\s+(?:(\[[ x✓✔×☐☑]\])\s*)?(.*)$/i;
const CHECKED = /^\[[x✓✔×☑]\]$/i;
const OTHER_ROW = /^(?:type something\.?|type here\b.*|other)$/i;
const SUBMIT_ROW = /^(?:next|submit|done)$/i;
const TAB_BAR = /[←→].*(?:Submit|☐|☑|✔|✓)|^\s*[☐☑✔✓]\s+\S+/;
const FOOTER = /\bEsc to cancel\b/i;

export interface ClaudeAsk {
  id: string;
  form: AskForm;
  cursor: number;
  /** Row index (in the full terminal menu) of "Type something." / "Other", if present. */
  otherRow: number | null;
  /** Row index (in the full terminal menu) of "Next" / "Submit" in multi-select, if present. */
  submitRow: number | null;
  /** Option index -> terminal menu row index (normally 1:1, preserved if any non-option row sat in between). */
  optionRows: number[];
  hasTabs: boolean;
}

function isOtherLabel(label: string): boolean {
  return OTHER_ROW.test(label.trim());
}

/** Parse a live Claude Code choice menu at the bottom of `screen`; null for Yes/No approvals or scrollback. */
export function parseClaudeAsk(screen: string): ClaudeAsk | null {
  if (parseApproval(screen) !== null) return null;
  const lines = screen.split("\n");
  const end = lines.findLastIndex((l) => FOOTER.test(l));
  if (end < 0) return null;
  if (lines.slice(end + 1).filter((l) => l.trim()).length > MAX_BELOW) return null;

  let first = end - 1;
  while (first >= 0 && !lines[first]!.trim()) first--;
  while (first >= 0 && lines[first]!.trim()) {
    const m = NUM.exec(lines[first]!);
    if (m && m[3] === "1") break;
    first--;
  }
  if (first < 1) return null;
  const firstMatch = NUM.exec(lines[first]!);
  if (!firstMatch || firstMatch[3] !== "1") return null;

  type RawRow = { label: string; extra: string[]; checked: boolean; hasBox: boolean; marked: boolean };
  const raw: RawRow[] = [];
  for (const l of lines.slice(first, end)) {
    if (RULE.test(l)) continue;
    const m = NUM.exec(l);
    if (m && Number(m[3]) === raw.length + 1) {
      const box = m[2] ?? m[4] ?? "";
      raw.push({
        label: (m[5] ?? "").trim(),
        extra: [],
        checked: box ? CHECKED.test(box) : false,
        hasBox: box.length > 0,
        marked: Boolean(m[1]),
      });
    } else if (l.trim() && raw.length > 0) {
      raw[raw.length - 1]!.extra.push(l.trim());
    }
  }
  if (raw.length < 2) return null;

  // Walk upward from `first` to extract the question and optional tab/header context.
  let qEnd = first - 1;
  while (qEnd >= 0 && !lines[qEnd]!.trim()) qEnd--;
  if (qEnd < 0) return null;

  const qLines: string[] = [];
  let top = qEnd;
  let tabLine = "";
  let blanks = 0;
  for (let steps = 0; top >= 0 && steps < 15; steps++, top--) {
    const line = lines[top]!;
    const trimmed = line.trim();
    if (RULE.test(line)) break;
    if (TAB_BAR.test(trimmed)) {
      tabLine = trimmed;
      break;
    }
    if (!trimmed) {
      blanks++;
      // Allow single blank lines inside a review summary, stop after two blanks or when no header/rule is nearby.
      if (qLines.length > 0 && blanks >= 2) break;
      continue;
    }
    blanks = 0;
    qLines.unshift(trimmed);
  }

  const question = qLines.join(" ").trim();
  if (!question) return null;

  const multi = raw.some((r) => r.hasBox);
  let otherRow: number | null = null;
  let submitRow: number | null = null;
  const options: AskOption[] = [];
  const optionRows: number[] = [];

  for (const [i, r] of raw.entries()) {
    if (i === raw.length - 1 && multi && SUBMIT_ROW.test(r.label)) {
      submitRow = i;
      continue;
    }
    if (otherRow === null && isOtherLabel(r.label)) {
      otherRow = i;
      continue;
    }
    const desc = r.extra.join(" ").trim();
    options.push({
      label: r.label,
      ...(desc ? { description: desc } : {}),
      checked: r.checked,
      disabled: false,
    });
    optionRows.push(i);
  }
  if (options.length === 0) return null;

  const cursor = Math.max(0, raw.findIndex((r) => r.marked));
  const hasTabs = tabLine.includes("←") || tabLine.includes("→") || /\bTab\b/i.test(lines[end]!);
  const field: AskField = { question, multi, options };
  const id = createHash("sha1")
    .update(`${tabLine}\n${question}\n${options.map((o) => o.label).join("\n")}\n${otherRow !== null ? "other" : ""}`)
    .digest("hex")
    .slice(0, 12);

  return {
    id,
    form: { fields: [field], supported: true },
    cursor,
    otherRow,
    submitRow,
    optionRows,
    hasTabs,
  };
}

function moveKeys(from: number, to: number): AskStep[] {
  if (to === from) return [];
  return Array<AskStep>(Math.abs(to - from)).fill(to > from ? "Down" : "Up");
}

/** Keys to answer a parsed Claude Code choice menu; null if the payload does not match the menu. */
export function claudeAskPlan(parsed: ClaudeAsk, answers: unknown, others?: unknown): AskStep[] | null {
  const field = parsed.form.fields[0];
  if (!field || !Array.isArray(answers) || answers.length !== 1) return null;
  const want = answers[0];
  if (!Array.isArray(want)) return null;

  let typed: string | null = null;
  if (others !== undefined) {
    if (!Array.isArray(others) || others.length !== 1) return null;
    const rawOther = others[0];
    if (rawOther !== null && rawOther !== undefined) {
      if (typeof rawOther !== "string") return null;
      const cleaned = rawOther.replace(/\s+/g, " ").trim();
      if (cleaned.length > MAX_TYPED) return null;
      if (cleaned) {
        if (parsed.otherRow === null) return null;
        typed = cleaned;
      }
    }
  }

  const validIdx = (n: unknown): n is number =>
    typeof n === "number" && Number.isInteger(n) && n >= 0 && n < field.options.length;

  const set = new Set<number>();
  for (const n of want) {
    if (!validIdx(n) || set.has(n)) return null;
    set.add(n);
  }

  if (!field.multi) {
    if (typed !== null) {
      if (set.size !== 0 || parsed.otherRow === null) return null;
      return [...moveKeys(parsed.cursor, parsed.otherRow), { text: typed }, "Enter"];
    }
    if (set.size !== 1) return null;
    const targetRow = parsed.optionRows[want[0] as number]!;
    return [...moveKeys(parsed.cursor, targetRow), "Enter"];
  }

  if (typed === null && set.size === 0) return null;
  const steps: AskStep[] = [];
  let at = parsed.cursor;
  for (const [i, opt] of field.options.entries()) {
    if (set.has(i) === opt.checked) continue;
    const row = parsed.optionRows[i]!;
    steps.push(...moveKeys(at, row), "Space");
    at = row;
  }
  if (typed !== null && parsed.otherRow !== null) {
    steps.push(...moveKeys(at, parsed.otherRow), { text: typed }, "Enter");
    at = parsed.otherRow;
  }
  if (parsed.submitRow !== null) {
    steps.push(...moveKeys(at, parsed.submitRow), "Enter");
  } else if (parsed.hasTabs) {
    steps.push("Tab");
  } else {
    steps.push("Enter");
  }
  return steps;
}
