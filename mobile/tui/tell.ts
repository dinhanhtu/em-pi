// "tell raspberry to run the tests" typed in an open agent pane's message box, as the phone's box does it (web/src/ui/useForward.ts):
// the words go to the other pane, or start omp in a project that has none, and not to this pane. The server (POST /api/tell) reads
// the command; a rex `rx:` pane is named and typed into like a tmux one.

import { opensLikeTell, startQuestion, tellDone, type TellResult } from "../web/src/tellLogic.ts";
import type { Api } from "./api.ts";

/** `say`: it went through, tell the person. `ask`: nothing is sent until `go` runs (after a yes), and it throws with the server's words when the target refuses. */
export type Forward = { say: string } | { ask: string; go: () => Promise<string> };

const tell = (api: Api, text: string, from: string, send: boolean) => api.post<TellResult>("/api/tell", send ? { text, from, send } : { text, from });

/** What a message typed in `from`'s box means: null when it is an ordinary message for this pane. Throws when the server cannot say. */
export async function forwardTell(api: Api, text: string, from: string): Promise<Forward | null> {
  if (!opensLikeTell(text)) return null;
  const t = await tell(api, text, from, false);
  if (t.kind === "start") {
    if (t.sent) return { say: tellDone(t) ?? "" };
    return {
      ask: `${startQuestion(t)} (y/n)`,
      go: async () => {
        const done = await tell(api, text, from, true);
        const said = done.kind === "start" && done.sent ? tellDone(done) : null;
        if (said === null) throw new Error(done.kind === "start" && done.reason ? done.reason : "Not sent.");
        return said;
      },
    };
  }
  if (t.kind !== "match") return null;
  if (t.sent) return { say: `Sent to ${t.name}: ${t.text}` };
  return {
    ask: `Send "${t.text}" to ${t.name} instead of this pane? (y/n)`,
    go: async () => {
      await api.post(`/api/panes/${encodeURIComponent(t.paneId)}/reply`, { text: t.text });
      return `Sent to ${t.name}: ${t.text}`;
    },
  };
}
