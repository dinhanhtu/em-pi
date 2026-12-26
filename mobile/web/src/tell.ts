// "tell raspberry to run the tests": a typed command for another agent pane. The server (mobile/tell.ts) decides which pane
// and what to pass on; this only keeps ordinary messages from costing a request.
import { get, post } from "./api.ts";
import { opensLikeTell, type TellResult } from "./tellLogic.ts";

/** What the server made of the text, or null when it does not open like a command. `from` is the pane it is typed in. Throws when the target would not take it. */
export async function tryTell(text: string, from?: string): Promise<TellResult | null> {
  if (!opensLikeTell(text)) return null;
  return post<TellResult & { ok: boolean }>("/api/tell", { text, from });
}

export const getTellDirect = () => get<{ direct: boolean }>("/api/tell").then((r) => r.direct);
export const setTellDirect = (direct: boolean) => post<{ direct: boolean }>("/api/tell", { direct }).then((r) => r.direct);

/** The same command again, now that the person said yes. */
export const confirmTell = (text: string, from?: string): Promise<TellResult> => post<TellResult & { ok: boolean }>("/api/tell", { text, from, send: true });
