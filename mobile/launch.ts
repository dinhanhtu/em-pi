// Start an agent in a pane that has none. A pane at a shell prompt gets the command typed into it;
// a pane running nvim gets a toggleterm float, since typing into nvim would land in whatever mode it is in.
// Every agent starts with full permissions (no approval prompts): that is the point of the button.

import { launchHost } from "./agents.ts";
import { discoverNvimSockets, openToggleterm } from "./nvim.ts";
import { ProcessTree, listProcesses } from "./proctree.ts";
import { resolve, type Failure } from "./screen.ts";
import { sendLiteralLine } from "./tmux.ts";

export const LAUNCH_AGENTS = {
  omp: "omp --approval-mode=yolo",
  agy: "agy --dangerously-skip-permissions",
  claude: "claude --dangerously-skip-permissions",
} as const;
export type LaunchAgent = keyof typeof LAUNCH_AGENTS;
export const isLaunchAgent = (v: unknown): v is LaunchAgent => typeof v === "string" && Object.hasOwn(LAUNCH_AGENTS, v);

export async function openAgent(paneId: string, agent: LaunchAgent): Promise<{ ok: true; where: "terminal" | "toggleterm" } | Failure> {
  const r = await resolve(paneId);
  if ("ok" in r) return r;
  if (r.agent) return { ok: false, error: "This pane already runs an agent.", status: 409 };
  const host = launchHost(r.pane.command);
  if (!host) return { ok: false, error: "This pane is not at a shell or in nvim.", status: 403 };
  const command = LAUNCH_AGENTS[agent];
  if (host === "shell") {
    await sendLiteralLine(paneId, command);
    return { ok: true, where: "terminal" };
  }
  const tree = new ProcessTree(await listProcesses());
  const socket = discoverNvimSockets().find((s) => tree.isAncestor(r.pane.pid, s.pid));
  if (!socket) return { ok: false, error: "No nvim server found for this pane.", status: 502 };
  const done = await openToggleterm(socket.socket, command);
  return done === "ok" ? { ok: true, where: "toggleterm" } : { ok: false, error: done === "no-toggleterm" ? "That nvim has no toggleterm." : "Could not reach nvim.", status: 502 };
}
