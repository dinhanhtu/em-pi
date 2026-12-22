// Which answer a permission dialog's row sends, shared by the phone's panel and the text client.

import type { Approval } from "./types.ts";

export const isDeny = (label: string): boolean => /^(deny|no|reject)\b/i.test(label);

/** The first row approves and a Deny/No/Reject row denies, whatever its position; any other row is sent by its index. */
export const choiceOf = (a: Approval, i: number): "approve" | "deny" | number => (i === 0 ? "approve" : isDeny(a.options[i]!) ? "deny" : i);

/**
 * Whether a failed read of a pane's dialog says the pane closed (its 404). The panel asks every second, and a card left on
 * screen for a pane that had just closed asked on in vain (17 failed requests in a week); only the 404 stops it, a blip keeps asking.
 */
export const approvalGone = (err: unknown): boolean => (err as { status?: number } | null)?.status === 404;

/** The tap named a dialog that is no longer on screen (the 409 of this route): it was answered in the terminal, by autopilot or by another phone, or it moved on. */
export const approvalStale = (err: unknown): boolean => (err as { status?: number } | null)?.status === 409;
