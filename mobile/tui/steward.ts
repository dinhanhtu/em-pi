// The steward's report on one open pane, as the phone's steward band gives it: POST /api/panes/:id/steward starts a job
// (no message goes to the pane), GET /api/steward/:id is followed until it ends. The server takes any pane id, so a rex
// `rx:` pane is reported on the same way as a tmux one; what the steward proposes to open is only listed here, and what it
// proposes to send waits for the person's digit (`sendProposal`), as the phone's Send button does.

import type { Api } from "./api.ts";
import { wrap } from "./term.ts";

// The same shape as the phone's Send, kept here so the text client does not pull the phone's DOM code into its typecheck.
interface Send {
  paneId: string;
  name: string;
  text: string;
}

export interface StewardReport {
  state: "working" | "done" | "failed";
  text: string;
  error: string | null;
  sends: Send[];
  opens: string[];
  /** What came of sending each proposed message (by its place in `sends`): "sent", or the reason it was refused. */
  outcome?: Record<number, string>;
}

export const stewardWorking = (): StewardReport => ({ state: "working", text: "", error: null, sends: [], opens: [] });

interface Job {
  state: "working" | "done" | "failed";
  text?: string;
  sends?: Send[];
  opens?: string[];
  error?: string;
}

const POLL_MS = 1000;
const GIVE_UP_MS = 100_000;

/** Starts the report and waits for it; `stale` ends the wait when the person has left the screen. */
export async function askSteward(
  api: Api,
  paneId: string,
  stale: () => boolean,
  sleep: (ms: number) => Promise<unknown> = (ms) => Bun.sleep(ms),
  pollMs = POLL_MS,
  giveUpMs = GIVE_UP_MS,
): Promise<StewardReport | null> {
  const failed = (error: string): StewardReport => ({ ...stewardWorking(), state: "failed", error });
  try {
    const { id } = await api.post<{ id: string }>(`/api/panes/${encodeURIComponent(paneId)}/steward`, {});
    for (let waited = 0; waited < giveUpMs; waited += pollMs) {
      await sleep(pollMs);
      if (stale()) return null;
      const j = await api.get<Job>(`/api/steward/${encodeURIComponent(id)}`);
      if (j.state === "done") return { state: "done", text: j.text ?? "", error: null, sends: j.sends ?? [], opens: j.opens ?? [] };
      if (j.state === "failed") return failed(j.error ?? "The steward could not answer.");
    }
    return failed("The steward took too long.");
  } catch (err) {
    return failed((err as Error).message);
  }
}

/** Types proposal `n` (0-based) into its pane, as the phone's Send does; a refused one keeps its reason and can be tried again. */
export async function sendProposal(api: Api, r: StewardReport, n: number): Promise<string | null> {
  const s = r.sends[n];
  if (!s || r.outcome?.[n] === "sent") return null;
  try {
    await api.post(`/api/panes/${encodeURIComponent(s.paneId)}/reply`, { text: s.text });
    r.outcome = { ...r.outcome, [n]: "sent" };
    return `Sent to ${s.name}.`;
  } catch (err) {
    r.outcome = { ...r.outcome, [n]: (err as Error).message };
    return null;
  }
}

/** The report's rows: its words, then what it would pass on (numbered, with what came of sending it) or open. */
export function stewardLines(r: StewardReport, width: number): string[] {
  if (r.state === "working") return ["The steward is reading the pane…"];
  if (r.state === "failed") return wrap(r.error ?? "The steward could not answer.", width);
  const rows = wrap(r.text || "The steward had nothing to add.", width);
  if (r.sends.length) {
    rows.push("", "It would pass on:");
    r.sends.forEach((s, i) => {
      const o = r.outcome?.[i];
      rows.push(...wrap(`${i < 9 ? i + 1 : "-"}. ${s.name}: ${s.text}`, width), ...(o === "sent" ? [`   Sent to ${s.name}.`] : o ? wrap(`   ${o}`, width) : []));
    });
  }
  if (r.opens.length) rows.push("", `No agent open for: ${r.opens.join(", ")}`);
  return rows;
}
