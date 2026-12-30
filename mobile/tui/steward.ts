// The steward's report on one open pane, as the phone's steward band gives it: POST /api/panes/:id/steward starts a job
// (no message goes to the pane; no pane id means the desk-wide report across every agent pane, POST /api/steward), GET /api/steward/:id is followed until it ends. The server takes any pane id, so a rex
// `rx:` pane is reported on the same way as a tmux one; what the steward proposes to pass on or to open waits for the person's
// digit (`sendProposal`, `openProposal`), as the phone's Send and Open buttons do. The digits run through the messages first, then the projects.

import type { Api } from "./api.ts";
import { openIn } from "./projects.ts";
import { stewardBrief } from "./steward-brief.ts";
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
  /** What came of each proposal (by its place in `sends`, then `opens`): "sent", "opening", or the reason it was refused. */
  outcome?: Record<number, string>;
  /** The question this report answers; "" for the plain report. */
  asked: string;
}

export const stewardWorking = (asked = ""): StewardReport => ({ state: "working", text: "", error: null, sends: [], opens: [], asked });

/** One key in the question box: `text` is edited in place; "ask" and "cancel" end the typing. */
export function askBoxKey(box: { text: string }, k: string): "ask" | "cancel" | "typing" {
  if (k === "esc") return "cancel";
  if (k === "enter") return box.text.trim() === "" ? "cancel" : "ask";
  if (k === "backspace") box.text = [...box.text].slice(0, -1).join("");
  else if ([...k].length === 1 && k >= " ") box.text += k;
  return "typing";
}

interface Job {
  state: "working" | "done" | "failed";
  text?: string;
  sends?: Send[];
  opens?: string[];
  error?: string;
}

const POLL_MS = 1000;
const GIVE_UP_MS = 100_000;

/** Starts the report (or the answer to `ask`, as the phone's question box does) and waits for it; `stale` ends the wait when the person has left the screen. A null `paneId` asks about all the agent panes at once. */
export async function askSteward(
  api: Api,
  paneId: string | null,
  ask: string,
  stale: () => boolean,
  sleep: (ms: number) => Promise<unknown> = (ms) => Bun.sleep(ms),
  pollMs = POLL_MS,
  giveUpMs = GIVE_UP_MS,
): Promise<StewardReport | null> {
  const failed = (error: string): StewardReport => ({ ...stewardWorking(ask), state: "failed", error });
  try {
    const { id } = await api.post<{ id: string }>(paneId === null ? "/api/steward" : `/api/panes/${encodeURIComponent(paneId)}/steward`, await stewardBrief(api, ask));
    for (let waited = 0; waited < giveUpMs; waited += pollMs) {
      await sleep(pollMs);
      if (stale()) return null;
      const j = await api.get<Job>(`/api/steward/${encodeURIComponent(id)}`);
      if (j.state === "done") return { state: "done", text: j.text ?? "", error: null, sends: j.sends ?? [], opens: j.opens ?? [], asked: ask };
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

/** Starts omp in project `n` (0-based among `opens`) as the phone's Open does; the new pane's id, or null when nothing was opened (the reason stays on the row). */
export async function openProposal(api: Api, r: StewardReport, n: number): Promise<{ paneId: string; name: string } | null> {
  const name = r.opens[n];
  const at = r.sends.length + n;
  if (name === undefined || r.outcome?.[at] === "opening") return null;
  r.outcome = { ...r.outcome, [at]: "opening" };
  const opened = await openIn(api, { name, open: 0 }, 1);
  if ("paneId" in opened) return (delete r.outcome[at], { paneId: opened.paneId, name });
  r.outcome = { ...r.outcome, [at]: opened.note };
  return null;
}

const digit = (i: number): string => (i < 9 ? String(i + 1) : "-");

/** The report's rows: its words, then what it would pass on or open (numbered, with what came of each). */
export function stewardLines(r: StewardReport, width: number, desk = false): string[] {
  const asked = r.asked ? [...wrap(`You asked: ${r.asked}`, width), ""] : [];
  if (r.state === "working") return [...asked, `The steward is reading the ${desk ? "panes" : "pane"}…`];
  if (r.state === "failed") return [...asked, ...wrap(r.error ?? "The steward could not answer.", width)];
  const rows = [...asked, ...wrap(r.text || "The steward had nothing to add.", width)];
  const outcome = (at: number, done: string): string[] => {
    const o = r.outcome?.[at];
    return o === "sent" ? [`   ${done}`] : o === "opening" ? ["   Opening\u2026"] : o ? wrap(`   ${o}`, width) : [];
  };
  if (r.sends.length) {
    rows.push("", "It would pass on:");
    r.sends.forEach((s, i) => rows.push(...wrap(`${digit(i)}. ${s.name}: ${s.text}`, width), ...outcome(i, `Sent to ${s.name}.`)));
  }
  if (r.opens.length) {
    rows.push("", "No agent open for (omp starts there):");
    r.opens.forEach((name, i) => rows.push(...wrap(`${digit(r.sends.length + i)}. ${name}`, width), ...outcome(r.sends.length + i, "")));
  }
  return rows;
}
