import { post } from "../api.ts";
import { confirmTell, tryTell } from "../tell.ts";
import { startQuestion, tellDone } from "../tellLogic.ts";

/**
 * What a message typed in an agent pane's box does when it is "tell <other pane> ...": it goes to that pane and not to this
 * one, at once when "send without asking" is on, else after a Yes. "sent": handled, clear the box. "declined": nothing was sent,
 * keep the draft. null: not a forward, send it here as usual.
 */
export function useForward(from: string, ask: (question: string, action: string) => Promise<boolean>, onError: (m: string) => void, onNotice: (m: string) => void) {
  return async (text: string): Promise<"sent" | "declined" | null> => {
    let t;
    try {
      t = await tryTell(text, from);
    } catch (err) {
      onError((err as Error).message);
      return "declined";
    }
    if (t?.kind === "start") {
      try {
        if (!t.sent && !(await ask(startQuestion(t), "start omp there"))) return "declined";
        const done = t.sent ? t : await confirmTell(text, from);
        const said = done.kind === "start" && done.sent ? tellDone(done) : null;
        if (said === null) {
          onError(done.kind === "start" && done.reason ? done.reason : "Not sent.");
          return "declined"; // the draft stays
        }
        onNotice(said);
        return "sent";
      } catch (err) {
        onError(`${t.project}: ${(err as Error).message}`);
        return "declined";
      }
    }
    if (t?.kind !== "match") return null;
    if (!t.sent) {
      if (!(await ask(`Send "${t.text}" to ${t.name} instead of this pane?`, "send to the other pane"))) return "declined";
      try {
        await post(`/api/panes/${encodeURIComponent(t.paneId)}/reply`, { text: t.text });
      } catch (err) {
        onError(`${t.name}: ${(err as Error).message}`);
        return "declined";
      }
    }
    onNotice(`Sent to ${t.name}: ${t.text}`);
    return "sent";
  };
}
