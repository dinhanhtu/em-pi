// "tell raspberry to run the tests": a typed command for another agent pane. The server (mobile/tell.ts) decides which pane
// and what to pass on; this only keeps ordinary messages from costing a request.
import { get, post } from "./api.ts";

/** Same opening as the server's (mobile/tell-verb.ts): "tell", "ask" (also "tell to", "ask to"), "have" or "send to", maybe after "please". */
const TELL_VERB = /^\s*(?:please\s+)?(?:(?:tell|ask)(?:\s+to)?|have|send\s+to)\s+@?\S/i;

export type TellResult =
  | { kind: "none" | "self" }
  | { kind: "ambiguous"; names: string[] }
  | { kind: "match"; paneId: string; name: string; text: string; sent: boolean }
  /** A project with no agent running: omp is started there (once confirmed, unless "send without asking" is on). */
  | { kind: "start"; project: string; text: string; sent: boolean; paneId?: string; reason?: string };

type Start = Extract<TellResult, { kind: "start" }>;

/** What the server made of the text, or null when it does not open like a command. `from` is the pane it is typed in. Throws when the target would not take it. */
export async function tryTell(text: string, from?: string): Promise<TellResult | null> {
  if (!TELL_VERB.test(text)) return null;
  return post<TellResult & { ok: boolean }>("/api/tell", { text, from });
}

export const getTellDirect = () => get<{ direct: boolean }>("/api/tell").then((r) => r.direct);
export const setTellDirect = (direct: boolean) => post<{ direct: boolean }>("/api/tell", { direct }).then((r) => r.direct);

/** What a command that went through says, or null when nothing was sent on. */
export function tellDone(t: TellResult): string | null {
  if (t.kind === "match") return t.sent ? `Sent to ${t.name}: ${t.text}` : null;
  if (t.kind === "start") return t.sent ? `Started omp in ${t.project} and sent: ${t.text}` : (t.reason ?? null);
  return null;
}

export const startQuestion = (t: Start): string => `${t.project} has no agent running. Start omp there and send "${t.text}"?`;

/** The same command again, now that the person said yes. */
export const confirmTell = (text: string, from?: string): Promise<TellResult> => post<TellResult & { ok: boolean }>("/api/tell", { text, from, send: true });
