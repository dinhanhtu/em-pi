// The choices a routine's file declares (which agent or model its steps use), set from the text client as the phone's Options box does
// (POST /api/routines/:name/option). A step reads the value when it starts, so a pick applies to the next step, also a retry.

import { optionsSummary } from "../web/src/routineLogic.ts";
import type { RoutineOption } from "../web/src/types.ts";
import { clip } from "./term.ts";
import { selectRow, t } from "./theme.ts";

export interface OptionsState {
  routine: string;
  sel: number;
}

export type OptionsStep = "back" | { key: string; value: string } | null;

/** One key: ↑↓ choose an option, ←→ (or Enter, Space) step through its choices, wrapping; the step is for the caller to send. */
export function optionsKey(s: OptionsState, options: RoutineOption[], k: string): OptionsStep {
  if (k === "q" || k === "esc") return "back";
  if (k === "up" || k === "k") s.sel = Math.max(0, s.sel - 1);
  else if (k === "down" || k === "j") s.sel = Math.min(Math.max(0, options.length - 1), s.sel + 1);
  else if (["left", "h", "right", "l", "enter", " "].includes(k)) {
    const o = options[s.sel];
    if (!o || o.choices.length < 2) return null;
    const back = k === "left" || k === "h";
    const at = Math.max(0, o.choices.indexOf(o.value));
    return { key: o.key, value: o.choices[(at + (back ? o.choices.length - 1 : 1)) % o.choices.length]! };
  }
  return null;
}

export function optionLines(s: OptionsState, options: RoutineOption[], w: number): string[] {
  const head = [`  ${t.accent(s.routine)}  ${t.muted(optionsSummary(options).replace(/^Options/, "options"))}`];
  if (!options.length) return [...head, "", `  ${t.muted("This routine's file declares no choices.")}`];
  const rows = options.map((o, n) => {
    const on = n === s.sel;
    const place = o.choices.length > 1 ? t.muted(`  ${o.choices.indexOf(o.value) + 1}/${o.choices.length}`) : "";
    const mark = o.value === o.default ? t.muted(" (default)") : "";
    return selectRow(clip(` ${on ? t.fg(o.label) : t.soft(o.label)}  ${t.cyan(o.value)}${mark}${place}`, w), on, w);
  });
  return [...head, ...rows];
}

export const optionsHint = (options: RoutineOption[]): string => (options.some((o) => o.choices.length > 1) ? "↑↓ choose · ←→ or Enter change · q back" : "q back");
