// What a "tell raspberry to run the tests" command is and what to say about its outcome: the phone (tell.ts) and the text client share it.

/** Same opening as the server's (mobile/tell-verb.ts): "tell", "ask" (also "tell to", "ask to"), "have" or "send to", maybe after "please". */
const TELL_VERB = /^\s*(?:please\s+)?(?:(?:tell|ask)(?:\s+to)?|have|send\s+to)\s+@?\S/i;

/** Ordinary messages must not cost a request: only text that opens like a command is worth asking the server about. */
export const opensLikeTell = (text: string): boolean => TELL_VERB.test(text);

export type TellResult =
  | { kind: "none" | "self" }
  | { kind: "ambiguous"; names: string[] }
  | { kind: "match"; paneId: string; name: string; text: string; sent: boolean }
  /** A project with no agent running: omp is started there (once confirmed, unless "send without asking" is on). */
  | { kind: "start"; project: string; text: string; sent: boolean; paneId?: string; reason?: string };

export type TellStart = Extract<TellResult, { kind: "start" }>;

/** What a command that went through says, or null when nothing was sent on. */
export function tellDone(t: TellResult): string | null {
  if (t.kind === "match") return t.sent ? `Sent to ${t.name}: ${t.text}` : null;
  if (t.kind === "start") return t.sent ? `Started omp in ${t.project} and sent: ${t.text}` : (t.reason ?? null);
  return null;
}

export const startQuestion = (t: TellStart): string => `${t.project} has no agent running. Start omp there and send "${t.text}"?`;
