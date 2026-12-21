// What autopilot does with an agent's permission dialog ("Allow bash?", Yes / No) once nobody has answered it for the wait
// time. Pure. It presses a plain Yes, the row the cursor is already on when that is one, as Enter would; it never takes a
// row that makes the permission stick ("always", "for this session"), and leaves anything that looks destructive.

import type { Approval } from "./approval.ts";
import type { AutopilotSettings } from "./autopilot-rules.ts";

export const RISKY =
  /\brm\s+-\w*[rf]|--force\b|\bpush\s+(.*\s)?-f\b|reset\s+--hard|clean\s+-\w*f|branch\s+-D\b|drop\s+(table|database|schema)|\btruncate\b|\bmkfs\b|\bdd\s+if=|chmod\s+-R|\bsudo\b|\|\s*(ba|z)?sh\b|recursive|force-remove/i;
const YES = /^(yes|approve|allow|ok|okay)\b/i;
const STICKY = /always|don'?t ask|do not ask|session|\ball\b|every|remember|never/i;

export type ApprovalDecision = { kind: "answer"; index: number; label: string; why: string } | { kind: "leave"; why: string };

export function decideApproval(a: Approval, s: AutopilotSettings): ApprovalDecision {
  if (!s.choices) return { kind: "leave", why: "answering options by itself is switched off" };
  if (RISKY.test(`${a.question}\n${a.tool}\n${a.detail}`)) return { kind: "leave", why: "it looks destructive or hard to undo, so it needs your call" };
  const plain = (i: number) => YES.test(a.options[i] ?? "") && !STICKY.test(a.options[i]!);
  const index = plain(a.cursor) ? a.cursor : a.options.findIndex((_, i) => plain(i));
  if (index < 0) return { kind: "leave", why: "there is no plain Yes row to press" };
  return { kind: "answer", index, label: a.options[index]!, why: `nobody answered for ${s.wait} min; took the default, ${a.options[index]}` };
}
