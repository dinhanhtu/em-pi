// An idle omp or Claude Code pane that offers a next message in its input box (ghost.ts) is waiting for a person to say "yes,
// go on". Like an ask form it waits the set time for you first; then autopilot sends that message as it is, and logs it. The
// same line as the other rules holds: a suggestion that looks destructive, or a commit-and-push with that switch off, stays
// for you (the card keeps showing it), and each suggestion is judged once.

import { COMMIT_PUSH, skipsProject, type AutopilotSettings } from "./autopilot-rules.ts";
import { RISKY } from "./autopilot-approval-rules.ts";
import type { AutopilotWatch } from "./autopilot-watch.ts";
import { sendText } from "./screen.ts";
import { paneSnapshot } from "./snapshot.ts";

/** A sign-off or a "wait for me" ("Thanks, that's all for now. I'll message you when the key arrives."): it gives the agent nothing to do, and sending it only starts a pointless exchange. */
const SIGN_OFF =
  /^(thanks|thank you|ok|okay|sounds good|great|got it|cheers)\W*$|that'?s all|nothing (else|more)\b|\bi'?ll (message|ping|tell|let|get back|come back)|\bi will (message|ping|tell|let|get back|come back)|\b(message|ping|tell) you when|\bwhen (it|the \w+( \w+)?|i|you) (arrives?|is ready|are ready|have|get|got)\b|\bno (further|more) (action|work)\b/i;

export type SuggestionDecision = { kind: "send"; why: string } | { kind: "leave"; why: string };

export function decideSuggestion(text: string, s: AutopilotSettings): SuggestionDecision {
  if (!s.choices) return { kind: "leave", why: "answering by itself is switched off" };
  if (SIGN_OFF.test(text)) return { kind: "leave", why: "the suggestion is a sign-off or says you will come back, not something for the agent to do" };
  if (RISKY.test(text)) return { kind: "leave", why: "the suggestion looks destructive or hard to undo, so it needs your call" };
  if (COMMIT_PUSH.test(text) && !s.commit) return { kind: "leave", why: "the suggestion commits and pushes and that switch is off" };
  return { kind: "send", why: `nobody replied for ${s.wait} min; sent the agent's own suggestion` };
}

interface Pane {
  paneId: string;
  cwd: string;
  busy: boolean;
  ghost: string | null;
}

export interface SuggestDeps {
  snapshot: () => Promise<Pane[]>;
  send: (paneId: string, text: string) => Promise<{ ok: boolean }>;
}

export function paneSuggestions(deps: SuggestDeps = { snapshot: paneSnapshot, send: sendText }): (w: AutopilotWatch) => Promise<void> {
  return async (w) => {
    const open = new Set<string>();
    for (const pane of await deps.snapshot()) {
      if (pane.busy || !pane.ghost) continue;
      const text = pane.ghost;
      const key = `s:${pane.paneId}:${Bun.hash(text)}`;
      open.add(key);
      if (!w.due(key) || !w.fresh(key)) continue;
      const entry = { source: "pane" as const, id: pane.paneId, title: `Suggested reply: ${text}` };
      const d = skipsProject(w.settings, pane.cwd) ? { kind: "leave" as const, why: "you told autopilot to leave this project to you" } : decideSuggestion(text, w.settings);
      if (d.kind === "leave") {
        w.leave(key, { ...entry, why: d.why });
        continue;
      }
      // It may have been typed over or sent while the wait ran out; send only the one that was judged.
      const now = (await deps.snapshot()).find((p) => p.paneId === pane.paneId);
      if (!now || now.busy || now.ghost !== text) continue;
      const res = await deps.send(pane.paneId, text);
      if (res.ok) w.note({ ...entry, action: "answered", answer: text, why: d.why });
      else w.leave(key, { ...entry, why: "could not send it from here; it is still waiting for you" });
    }
    w.settle("s:", open);
  };
}
