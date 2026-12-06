// Pure gate UI helpers — no DOM, unit-testable with bun.

import type { GateItem } from "./types.ts";

/** True when the selection satisfies min/max constraints for this gate. */
export function selectionValid(gate: GateItem, selected: Set<string>): boolean {
  if (selected.size < gate.min) return false;
  if (!gate.multi && selected.size > 1) return false;
  for (const id of selected) if (!gate.options.some((o) => o.id === id)) return false;
  return true;
}

/** Label for the submit button, e.g. "Send 2 selected" or "Submit". */
export function submitLabel(selected: Set<string>): string {
  return selected.size > 0 ? `Send ${selected.size} selected` : "Submit";
}

/** Human-readable "expires in 3h 12m" or "expired" label; null when no expiry. */
export function expiresLabel(gate: GateItem, now = Date.now()): string | null {
  if (!gate.expires) return null;
  const exp = new Date(gate.expires).getTime();
  if (Number.isNaN(exp)) return null;
  const ms = exp - now;
  if (ms <= 0) return "expired";
  const totalMin = Math.ceil(ms / 60_000);
  if (totalMin < 60) return `expires in ${totalMin}m`;
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  return m === 0 ? `expires in ${h}h` : `expires in ${h}h ${m}m`;
}

/** True when this gate uses the simple approve/deny button layout. */
export function isApproveGate(gate: GateItem): boolean {
  return (
    !gate.multi &&
    gate.options.length === 2 &&
    gate.options[0]?.id === "approve" &&
    gate.options[1]?.id === "deny"
  );
}

/** True when this gate uses the single ack button layout. */
export function isAckGate(gate: GateItem): boolean {
  return !gate.multi && gate.options.length === 1 && gate.options[0]?.id === "ok";
}
