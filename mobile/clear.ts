// Clear a pane's screen the way `clear` does, and its scrollback too, so the dashboard (which reads the last lines
// including scrollback) shows a clean screen. Only for a pane with an agent or at a shell prompt: Ctrl-L is a redraw
// key for those, but could mean something else to whatever else runs in a pane.

import { KEY_BYTES, launchHost } from "./agents.ts";
import { clearTerminalScrollback, sendToChannel } from "./nvim.ts";
import { resolve, type Failure } from "./screen.ts";
import { clearHistory, sendKey } from "./tmux.ts";

const REDRAW_MS = 250; // time for the program to answer Ctrl-L: it pushes the old screen into the scrollback

export async function clearScreen(paneId: string): Promise<{ ok: true } | Failure> {
  const r = await resolve(paneId);
  if ("ok" in r) return r;
  if (!r.agent && launchHost(r.pane.command) !== "shell") return { ok: false, error: "This pane is not running an agent or at a shell prompt.", status: 403 };
  if (r.target?.kind === "nested") {
    if (!(await sendToChannel(r.target.socket, r.target.channel, KEY_BYTES["C-l"]!))) return { ok: false, error: "Delivery to nvim terminal failed.", status: 502 };
    await Bun.sleep(REDRAW_MS);
    await clearTerminalScrollback(r.target.socket, r.target.buf);
  } else {
    await sendKey(paneId, "C-l");
    await Bun.sleep(REDRAW_MS);
    await clearHistory(paneId);
  }
  return { ok: true };
}
