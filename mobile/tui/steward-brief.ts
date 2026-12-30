// What the phone adds to every steward request: the model that writes the report and what each report should cover. The phone
// keeps them on the device, and copies them to the server whenever it switches notifications (`/api/steward-notify`); that copy
// is the one place the text client can read them, so a report asked for here is written by the same model and covers the same
// things as the phone's, on a tmux pane and on a rex `rx:` pane alike.

import type { Api } from "./api.ts";

export interface StewardBrief {
  ask?: string;
  focus?: string;
  model?: string;
}

/** The request body: the question, and the saved focus and model when there are any. A host that cannot say gets the plain request, as before. */
export async function stewardBrief(api: Api, ask: string): Promise<StewardBrief> {
  const saved = await api.get<{ model?: unknown; focus?: unknown }>("/api/steward-notify").catch(() => null);
  const word = (v: unknown): string => (typeof v === "string" ? v.trim() : "");
  const focus = word(saved?.focus);
  const model = word(saved?.model);
  return { ...(ask ? { ask } : {}), ...(focus ? { focus } : {}), ...(model ? { model } : {}) };
}
