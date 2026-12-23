// "Change model" in the text client: the phone's pane model box, as a prompt under an open pane. The server types `/model <name>`
// into an omp or Claude Code pane only while the agent is idle, so a busy one is waited out as the phone does (idleRetry.ts).

import { whenIdle, type Retry } from "../web/src/idleRetry.ts";
import type { Api } from "./api.ts";

export interface ModelBox {
  text: string;
}

/** The agents the server can switch (pane-model.ts); agy's slash command is not verified. */
export const modelAgent = (agent: string | null): boolean => agent === "omp" || agent === "claude";

export type ModelStep = "typing" | "cancel" | { model: string };

/** One key at the model prompt: edits what is typed, or finishes it. An empty name is nothing to change. */
export function modelKey(b: ModelBox, k: string): ModelStep {
  if (k === "esc") return "cancel";
  if (k === "enter") return b.text.trim() === "" ? "cancel" : { model: b.text.trim() };
  if (k === "backspace") b.text = [...b.text].slice(0, -1).join("");
  else if ([...k].length === 1) b.text += k;
  return "typing";
}

export const modelPrompt = (b: ModelBox): string => `Model (typed as /model once the agent is idle) \u203a ${b.text}`;

export const modelWaiting = "The agent is working: the model changes when it is idle. Leave the pane to cancel.";

/** Posts the change, retrying while the agent is busy; "done", "stopped" or "gave up" (ten minutes busy). A refusal is thrown. */
export function changeModel(api: Api, paneId: string, model: string, o: Retry): ReturnType<typeof whenIdle> {
  return whenIdle(() => api.post(`/api/panes/${encodeURIComponent(paneId)}/model`, { model }), o);
}
