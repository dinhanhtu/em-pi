// Keys typed into an agent pane by the answer routes (ask form, approval dialog), and a look at its screen first.

import { keyBytes } from "./agents.ts";
import { captureTarget } from "./detect.ts";
import { sendToChannel } from "./nvim.ts";
import type { Resolved } from "./screen.ts";
import { capturePane, sendKey, sendText } from "./panes.ts";

// omp reads a key at a field boundary against what it last painted and treats it as a scroll when the screen
// has not caught up, so keys go one at a time with a frame between them.
const KEY_GAP_MS = 100;

/** Key names as tmux spells them (plus Space), or `{text}` typed as it is; false when delivery to an nvim terminal failed. */
export async function press(r: Resolved, keys: (string | { text: string })[]): Promise<boolean> {
  for (const [i, key] of keys.entries()) {
    if (i > 0) await Bun.sleep(KEY_GAP_MS);
    if (r.target?.kind === "nested") {
      const bytes = typeof key === "string" ? (key === "Space" ? " " : keyBytes(key)!) : key.text;
      if (!(await sendToChannel(r.target.socket, r.target.channel, bytes))) return false;
    } else if (typeof key === "string") {
      await sendKey(r.paneId, key);
    } else {
      await sendText(r.paneId, key.text);
    }
  }
  return true;
}

/** The pane's last `lines` lines, as plain text. */
export const look = (r: Resolved, lines: number): Promise<string> => (r.target ? captureTarget(r.target, lines) : capturePane(r.paneId, lines));
