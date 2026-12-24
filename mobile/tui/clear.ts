// "Clear" in the text client: the phone's button under a pane's settings, as an `L` key in an open pane. A rex `rx:` pane has no
// terminal to press Ctrl-L in, and its screen is the last lines of the block, so old output stays until the server clears it.
// Whether the pane may be cleared (an agent or a shell prompt) is the server's to say, so a refusal is shown as it words it.

import type { Api } from "./api.ts";

export const clearAsk = "Clear the screen? This also erases this pane's scrollback. (y/n)";

export async function clearPane(api: Api, paneId: string): Promise<true> {
  await api.post(`/api/panes/${encodeURIComponent(paneId)}/clear`, {});
  return true;
}
