// ↑ and ↓ in the command box of a pane at a shell prompt go back and forth through the commands run from this client, newest
// first, as the phone's Recent chips list them (web/src/logic.ts pushRecent keeps the list). A rex `rx:` block left at its shell is
// the usual such pane: it has no terminal of its own to press ↑ in, so the box is the only place an earlier command comes back.

/** Where ↑↓ stand: `at` is the recalled command (0 = newest), `draft` what was typed before the first ↑ so ↓ past the newest gives it back. */
export interface Recall {
  at: number;
  draft: string;
}

/** What the box holds after the key, and where the walk stands; null when the key changes nothing (no commands, or already at the oldest). */
export type RecallStep = { text: string; recall: Recall | undefined };

/** The chip the box's hint starts with while the list has commands, so ↑↓ is not a secret of a box that shows nothing until pressed. */
export const recentChip = (recent: readonly string[]): string => (recent.length > 0 ? "\u2191\u2193 recent \u00b7 " : "");

export function recallStep(recent: readonly string[], recall: Recall | undefined, text: string, k: "up" | "down"): RecallStep | null {
  if (k === "up") {
    const at = recall ? recall.at + 1 : 0;
    if (at >= recent.length) return null;
    return { text: recent[at]!, recall: { at, draft: recall ? recall.draft : text } };
  }
  if (!recall) return null;
  if (recall.at === 0) return { text: recall.draft, recall: undefined };
  return { text: recent[recall.at - 1]!, recall: { at: recall.at - 1, draft: recall.draft } };
}
