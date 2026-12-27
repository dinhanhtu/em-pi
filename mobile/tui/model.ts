// "Change model" in the text client: the phone's pane model box, as a prompt under an open pane. The server types `/model <name>`
// into an omp or Claude Code pane only while the agent is idle, so a busy one is waited out as the phone does (idleRetry.ts).

import { whenIdle, type Retry } from "../web/src/idleRetry.ts";
import { isModelName } from "../launch.ts";
import type { Api } from "./api.ts";
import { completeModel } from "./model-complete.ts";

export interface ModelBox {
  text: string;
  /** Why the last Enter or Tab had nothing to do; cleared by the next key. */
  note?: string;
  /** omp's models once the server has answered; Tab finishes the typed name from them. */
  models?: string[];
  /** What Tab found when more than one model matched; cleared by the next key. */
  options?: string[];
}

/** The agents the server can switch (pane-model.ts); agy's slash command is not verified. */
export const modelAgent = (agent: string | null): boolean => agent === "omp" || agent === "claude";

export type ModelStep = "typing" | "cancel" | { model: string };

const notAName = "A model name is one word: letters, digits, . / : @ _ + -";

/** One key at the model prompt: edits what is typed, or finishes it. An empty name is nothing to change; a name the server would
 * refuse (400) stays in the box with the reason, so the doomed request is never sent. */
export function modelKey(b: ModelBox, k: string): ModelStep {
  b.note = undefined;
  b.options = undefined;
  if (k === "esc") return "cancel";
  if (k === "tab") {
    if (!b.models?.length) b.note = "No model list from the server yet: type the name.";
    else {
      const c = completeModel(b.models, b.text);
      b.text = c.text;
      if (c.options.length > 0) b.options = c.options;
      if (c.matches === 0) b.note = "No model matches. Any name omp takes works: type it.";
    }
    return "typing";
  }
  if (k === "enter") {
    const name = b.text.trim();
    if (name === "") return "cancel";
    if (isModelName(name)) return { model: name };
    b.note = notAName;
    return "typing";
  }
  if (k === "backspace") b.text = [...b.text].slice(0, -1).join("");
  else if ([...k].length === 1) b.text += k;
  return "typing";
}

export const modelPrompt = (b: ModelBox): string => `${b.note ?? "Model (typed as /model once the agent is idle)"} \u203a ${b.text}`;

export const modelWaiting = "The agent is working: the model changes when it is idle. Leave the pane to cancel.";

/** Posts the change, retrying while the agent is busy; "done", "stopped" or "gave up" (ten minutes busy). A refusal is thrown. */
export function changeModel(api: Api, paneId: string, model: string, o: Retry): ReturnType<typeof whenIdle> {
  return whenIdle(() => api.post(`/api/panes/${encodeURIComponent(paneId)}/model`, { model }), o);
}
