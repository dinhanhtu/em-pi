// Pure gate UI helpers — no DOM, unit-testable with bun.

import { agoLabel } from "./logic.ts";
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

/** An answer button's text: it says "Sending…" once tapped, so a slow answer does not read as a tap that did nothing. */
export const answerLabel = (label: string, id: string, sent: string | null): string => (sent === id ? "Sending…" : label);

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

/** "asked 2h ago": how long an open question has waited for you, which an approval left overnight needs more than its expiry does. */
export function askedLabel(gate: GateItem, now = Date.now()): string | null {
  const t = Date.parse(gate.created);
  return Number.isNaN(t) ? null : `asked ${agoLabel(t, now)}`;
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

export const isTextGate = (gate: GateItem): boolean => gate.input === "text";

/** Characters typed, as the server counts them (code points, after trimming). */
export const typedLength = (text: string): number => [...text.trim()].length;

export const textMax = (gate: GateItem): number => gate.max ?? 2000;

/** True when the trimmed text is between the gate's `min` and `max` characters. */
export function textValid(gate: GateItem, text: string): boolean {
  const n = typedLength(text);
  return n >= gate.min && n <= textMax(gate);
}

/** "at least 3 characters · 12 of 40", the persistent hint under the box. */
export function textHint(gate: GateItem, text: string): string {
  const least = gate.min > 0 ? `at least ${gate.min} character${gate.min === 1 ? "" : "s"} · ` : "";
  return `${least}${typedLength(text)} of ${textMax(gate)}`;
}

/** A refusal in phone words: the two refusals that mean the question is gone say so and stop the buttons; anything else passes through. */
export function answerError(message: string): { text: string; gone: boolean } {
  if (message === "expired") return { text: "This question expired before your answer reached it.", gone: true };
  if (message === "not open") return { text: "This question was already answered or withdrawn.", gone: true };
  return { text: message, gone: false };
}

/** What an answered question shows: the choices, or the start of what was typed. */
export function answeredText(gate: GateItem): string {
  const a = gate.answer;
  if (!a) return gate.status;
  if (typeof a.text === "string") return a.text.length > 60 ? `${a.text.slice(0, 60)}…` : a.text;
  return a.selected.join(", ") || gate.status;
}

/** The open questions that only ask for an OK. Two or more of them get one button, because the usage log shows people tapping OK a card at a time. */
export const ackGates = (gates: GateItem[]): GateItem[] => gates.filter((g) => g.status === "open" && isAckGate(g));

/** Answers one at a time and stops at the first refusal, so what is left stays on screen with its reason; returns that reason, or null when all went through. */
export async function answerEach(ids: string[], send: (id: string) => Promise<unknown>): Promise<string | null> {
  for (const id of ids) {
    try {
      await send(id);
    } catch (err) {
      return (err as Error).message;
    }
  }
  return null;
}
