// agy (Antigravity CLI) `ask_question` choice menus:
// parses the live Question X/Y menu at the bottom of the screen and builds the key steps
// (Up/Down/Space/Enter or Write-in text) to answer it from web or TUI.

import { createHash } from "node:crypto";
import type { AskField, AskForm, AskOption, AskStep } from "./ask-form.ts";

const MAX_BELOW = 12; // agy's statusLine adds model/context/quota rows below the footer
const MAX_TYPED = 300;
const AGY_FOOTER = /↑\/↓\s*Navigate\b.*(?:\benter\b|\besc\b)/i;
const NUM_ROW = /^\s*([>❯›]?)\s*(\d+)\.\s+(?:(\[[ x✓✔]\])\s*)?(.*)$/i;
const CHECKED = /^\[[x✓✔]\]$/i;
const WRITE_IN = /^write-in\.{0,3}$/i;
const QUESTION_HDR = /^\s*Question\s+\d+\/\d+:\s*(.+)$/i;

export interface AgyAsk {
  id: string;
  form: AskForm;
  cursor: number;
  otherRow: number | null;
  optionRows: number[];
}

export function parseAgyAsk(screen: string): AgyAsk | null {
  const lines = screen.split("\n");
  const end = lines.findLastIndex((l) => AGY_FOOTER.test(l));
  if (end < 0) return null;
  if (lines.slice(end + 1).filter((l) => l.trim()).length > MAX_BELOW) return null;

  let qIdx = -1;
  for (let i = end - 1; i >= 0 && i >= end - 40; i--) {
    if (QUESTION_HDR.test(lines[i]!)) {
      qIdx = i;
      break;
    }
  }
  if (qIdx < 0) return null;
  const question = QUESTION_HDR.exec(lines[qIdx]!)![1]!.trim();
  if (!question) return null;

  type RawRow = { label: string; extra: string[]; checked: boolean; hasBox: boolean; marked: boolean };
  const raw: RawRow[] = [];
  for (const l of lines.slice(qIdx + 1, end)) {
    const m = NUM_ROW.exec(l);
    if (m && Number(m[2]) === raw.length + 1) {
      const box = m[3] ?? "";
      raw.push({
        label: (m[4] ?? "").trim(),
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

  const multi = raw.some((r) => r.hasBox) || /\bspace\s+Toggle\b/i.test(lines[end]!);
  let otherRow: number | null = null;
  const options: AskOption[] = [];
  const optionRows: number[] = [];

  for (const [i, r] of raw.entries()) {
    if (otherRow === null && WRITE_IN.test(r.label)) {
      otherRow = i;
      continue;
    }
    const label = [r.label, ...r.extra].join(" ").replace(/\s+/g, " ").trim();
    options.push({ label, checked: r.checked, disabled: false });
    optionRows.push(i);
  }
  if (options.length === 0) return null;

  const cursor = Math.max(0, raw.findIndex((r) => r.marked));
  const field: AskField = { question, multi, options };
  const id = createHash("sha1")
    .update(`agy\n${question}\n${options.map((o) => o.label).join("\n")}\n${otherRow !== null ? "writein" : ""}`)
    .digest("hex")
    .slice(0, 12);

  return { id, form: { fields: [field], supported: true }, cursor, otherRow, optionRows };
}

function moveKeys(from: number, to: number): AskStep[] {
  if (to === from) return [];
  return Array<AskStep>(Math.abs(to - from)).fill(to > from ? "Down" : "Up");
}

export function agyAskPlan(parsed: AgyAsk, answers: unknown, others?: unknown): AskStep[] | null {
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
      return [...moveKeys(parsed.cursor, parsed.otherRow), "Enter", { text: typed }, "Enter"];
    }
    if (set.size !== 1) return null;
    return [...moveKeys(parsed.cursor, parsed.optionRows[want[0] as number]!), "Enter"];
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
    steps.push(...moveKeys(at, parsed.otherRow), "Enter", { text: typed }, "Enter");
    return steps;
  }
  steps.push("Enter");
  return steps;
}
