// "Use this account" in the text client: the phone's account picker under a pane's Settings, as a `P` key in an open omp pane.
// The server types `/session pin <account>` only while the agent is idle, so a busy one is waited out as the phone does (idleRetry.ts).

import { whenIdle, type Retry } from "../web/src/idleRetry.ts";
import type { PaneAccount } from "../web/src/types.ts";
import type { Api } from "./api.ts";

type Choice = NonNullable<PaneAccount["pinChoices"]>[number];

export interface PinBox {
  choices: Choice[];
  sel: number;
}

/** Only an omp pane has choices (the account endpoint leaves them out for the others); null when it lists none. */
export function startPin(acc: PaneAccount | null | undefined): PinBox | null {
  const choices = acc?.pinChoices ?? [];
  if (choices.length === 0) return null;
  const at = choices.findIndex((c) => c.label === acc?.account || c.value === acc?.account);
  return { choices, sel: Math.max(0, at) };
}

export type PinStep = "choosing" | "cancel" | { account: string };

/** One key at the picker: ↑↓←→ or Tab move through the accounts (wrapping), Enter takes the one shown. */
export function pinKey(b: PinBox, k: string): PinStep {
  if (k === "esc") return "cancel";
  if (k === "enter") return { account: b.choices[b.sel]!.value };
  const n = b.choices.length;
  if (k === "down" || k === "right" || k === "tab" || k === "j") b.sel = (b.sel + 1) % n;
  else if (k === "up" || k === "left" || k === "shift-tab" || k === "k") b.sel = (b.sel + n - 1) % n;
  return "choosing";
}

/** " · 5h 97% · 7d 29%" left on an account, as the phone's picker rows say it (not imported: that file is React). */
const left = (windows: Choice["windows"]): string => {
  const parts = windows.filter((w) => w.key !== "month").map((w) => `${w.key} ${Math.round(w.remaining)}%`);
  return parts.length ? ` \u00b7 ${parts.join(" \u00b7 ")}` : "";
};

export function pinPrompt(b: PinBox): string {
  const c = b.choices[b.sel]!;
  return `Account (typed as /session pin once the agent is idle) \u203a ${c.label}${left(c.windows)} (${b.sel + 1}/${b.choices.length})`;
}

export const pinWaiting = "The agent is working: the account is pinned when it is idle. Leave the pane to cancel.";

/** Posts the pin, retrying while the agent is busy; "done", "stopped" or "gave up" (ten minutes busy). A refusal is thrown. */
export function pinAccount(api: Api, paneId: string, account: string, o: Retry): Promise<"done" | "stopped" | "gave up"> {
  return whenIdle(() => api.post(`/api/panes/${encodeURIComponent(paneId)}/pin-account`, { account }), o);
}
