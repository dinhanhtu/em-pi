// `O` in an open pane that runs no agent: the phone's "Open an agent" buttons. A rex `rx:` block left at a shell prompt is the usual case;
// the server types the full-permission command into it (`POST /api/panes/:id/open`), so the block needs no terminal of its own.

import type { Api } from "./api.ts";

export type Launch = "shell" | "nvim";
export const OPEN_AGENTS = { o: "omp", a: "agy", c: "claude" } as const;
export type OpenAgentName = (typeof OPEN_AGENTS)[keyof typeof OPEN_AGENTS];

export interface OpenBox {
  where: Launch;
  /** Null while the agent is still to be chosen; then the optional model is typed. */
  agent: OpenAgentName | null;
  model: string;
}

export type OpenStep = "typing" | "cancel" | { agent: OpenAgentName; model: string | null };

/** One key at the prompt: picks the agent, then edits the optional model until Enter. */
export function openKey(b: OpenBox, k: string): OpenStep {
  if (k === "esc") return "cancel";
  if (!b.agent) {
    const agent = (OPEN_AGENTS as Record<string, OpenAgentName | undefined>)[k];
    if (agent) b.agent = agent;
    return "typing";
  }
  if (k === "enter") return { agent: b.agent, model: b.model.trim() || null };
  if (k === "backspace") b.model = [...b.model].slice(0, -1).join("");
  else if ([...k].length === 1) b.model += k;
  return "typing";
}

export const openPrompt = (b: OpenBox): string =>
  b.agent
    ? `Model for ${b.agent} (empty: its own default) \u203a ${b.model}`
    : `Open which agent ${b.where === "nvim" ? "in a toggleterm float" : "in this terminal"}, with full permissions? o omp \u00b7 a agy \u00b7 c claude`;

export const openHint = (b: OpenBox): string => (b.agent ? "Enter open it · Esc cancel" : "o/a/c choose · Esc cancel");

/** Where an agent could start in the pane, as the screen says it (null: an agent runs there, or it is not at a shell). */
export async function launchOf(api: Api, paneId: string): Promise<Launch | null> {
  const r = await api.get<{ launch?: Launch | null }>(`/api/panes/${encodeURIComponent(paneId)}/screen?lines=1`);
  return r.launch ?? null;
}

export async function openAgentIn(api: Api, paneId: string, agent: OpenAgentName, model: string | null): Promise<void> {
  await api.post(`/api/panes/${encodeURIComponent(paneId)}/open`, { agent, model: model ?? undefined });
}

export const openRefusal = (agent: string | null): string => (agent ? `${agent} already runs in this pane.` : "This pane is not at a shell prompt: there is nowhere to open an agent.");
