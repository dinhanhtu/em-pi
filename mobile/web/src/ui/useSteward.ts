import { useCallback, useEffect, useRef, useState } from "react";
import { get, post } from "../api.ts";

export interface Report {
  state: "idle" | "working" | "done" | "failed";
  text: string;
  error: string | null;
  /** When it was written (ms), and what was asked ("" for the plain report). */
  at: number | null;
  asked: string;
  /** Messages the steward proposes to pass on to agents; nothing is sent until the person approves each. */
  sends: Send[];
  /** Projects the question named that have no agent open; each is offered as a card that opens it on a tap. */
  opens: string[];
}

export interface Send {
  paneId: string;
  name: string;
  text: string;
}

const NONE: Report = { state: "idle", text: "", error: null, at: null, asked: "", sends: [], opens: [] };
const POLL_MS = 1000;
const GIVE_UP_MS = 100_000;

interface Job {
  state: "working" | "done" | "failed";
  text?: string;
  sends?: Send[];
  opens?: string[];
  error?: string;
}

/** Asks the steward behind `endpoint` for a report, or an answer when `ask` is given, and follows the job until it ends. `run` resolves with the text, or null on a failure. */
export function useSteward(endpoint: string) {
  const [report, setReport] = useState<Report>(NONE);
  const gen = useRef(0); // a newer request, another pane or leaving the view makes an older poll stop
  useEffect(() => {
    gen.current++;
    setReport(NONE);
    return () => void gen.current++;
  }, [endpoint]);
  const run = useCallback(async (ask: string, model: string, focus: string): Promise<string | null> => {
    const mine = ++gen.current;
    const fail = (error: string) => { if (gen.current === mine) setReport({ ...NONE, state: "failed", error, asked: ask }); return null; };
    setReport((r) => ({ ...r, state: "working", error: null, asked: ask, sends: [], opens: [] }));
    try {
      const { id } = await post<{ id: string }>(endpoint, { ask, focus, model: model || undefined });
      const until = Date.now() + GIVE_UP_MS;
      while (gen.current === mine && Date.now() < until) {
        await new Promise((r) => setTimeout(r, POLL_MS));
        if (gen.current !== mine) return null;
        const j = await get<Job>(`/api/steward/${id}`);
        if (j.state === "done") {
          if (gen.current === mine) setReport({ state: "done", text: j.text ?? "", error: null, at: Date.now(), asked: ask, sends: j.sends ?? [], opens: j.opens ?? [] });
          return j.text ?? "";
        }
        if (j.state === "failed") return fail(j.error ?? "The steward could not answer.");
      }
      return gen.current === mine ? fail("The steward took too long.") : null;
    } catch (err) {
      return fail((err as Error).message);
    }
  }, [endpoint]);
  /** Shows a result that needed no model: a command sent on, or one ready to send. */
  const show = useCallback((r: Partial<Report>) => {
    gen.current++;
    setReport({ ...NONE, state: "done", at: Date.now(), ...r });
  }, []);
  return { report, run, show };
}
