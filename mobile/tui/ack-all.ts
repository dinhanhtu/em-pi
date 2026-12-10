// OK all in the text client's Inbox: the phone's one button for several questions that only ask for an OK, on a key.

import { ackGates, answerEach } from "../web/src/gateLogic.ts";
import type { GateItem } from "../web/src/types.ts";

/** Same threshold as the phone: a single question is answered the usual way, so the key is only offered for two or more. */
export const okAllHint = (gates: GateItem[]): string => (ackGates(gates).length >= 2 ? ` · O OK all ${ackGates(gates).length}` : "");

/** Answers each one in turn and stops at the first refusal, so what is left stays in the Inbox with its reason in the toast. */
export async function okAll(gates: GateItem[], post: (path: string, body: unknown) => Promise<unknown>): Promise<{ text: string; bad: boolean }> {
  const ids = ackGates(gates).map((g) => g.id);
  if (ids.length < 2) return { text: "OK all needs two or more questions that only ask for an OK.", bad: true };
  const failed = await answerEach(ids, (id) => post(`/api/gates/${encodeURIComponent(id)}/answer`, { selected: ["ok"] }));
  return failed ? { text: failed, bad: true } : { text: `Answered ${ids.length} questions.`, bad: false };
}
