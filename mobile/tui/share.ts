// A shared omp session in the text client, as the phone's pane card has it: "Open shared session" and "Stop sharing". Sharing is started
// with /collab in the pane itself, so this only reads the link the server keeps and can end it. A terminal cannot open a browser tab,
// so `H` copies the link instead. The server types the command into a rex `rx:` block as it does into a tmux pane, so both work there.

import type { Pane } from "../web/src/types.ts";
import type { Api } from "./api.ts";

export const stopSharingAsk = "Stop sharing this omp session? Its link stops working. (y/n)";

/** The link of an omp pane that is being shared, else null: the phone offers both actions only then. */
export const sharedLink = (p: Pane | undefined): string | null => (p?.isOmp && p.collabLink ? p.collabLink : null);

/** What `H` and `Z` say when the pane is not shared: the phone hides the buttons, a key press needs the reason. */
export const notShared = "This pane is not shared: type /collab in it to start sharing.";

export async function stopSharing(api: Api, paneId: string): Promise<true> {
  await api.post(`/api/panes/${encodeURIComponent(paneId)}/collab-stop`);
  return true;
}
