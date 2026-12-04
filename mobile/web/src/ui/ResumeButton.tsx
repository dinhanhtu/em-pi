import { useEffect, useState } from "react";
import { post } from "../api.ts";
import { go, paneHash } from "../router.ts";

/**
 * Continues this session in a new tmux window on the computer, started with full permissions like Open agent,
 * and opens that pane here. A first tap only asks; a second tap within a few seconds does it.
 */
export function ResumeButton({ id, onError, onAsk }: { id: string; onError: (message: string | null) => void; onAsk: (asking: boolean) => void }) {
  const [state, setState] = useState<"idle" | "ask" | "busy">("idle");

  useEffect(() => {
    onAsk(state === "ask");
    if (state !== "ask") return;
    const t = setTimeout(() => setState("idle"), 4000);
    return () => clearTimeout(t);
  }, [state]);

  const press = async () => {
    if (state === "idle") return setState("ask");
    setState("busy");
    onError(null);
    try {
      const r = await post<{ paneId: string }>(`/api/sessions/${encodeURIComponent(id)}/resume`, {});
      go(paneHash(r.paneId));
    } catch (err) {
      onError((err as Error).message);
      setState("idle");
    }
  };

  return (
    <button className="chip-btn resume-btn" aria-pressed={state === "ask"} disabled={state === "busy"} onClick={() => void press()}>
      {state === "idle" ? "Resume" : state === "ask" ? "Start it?" : "Starting…"}
    </button>
  );
}
