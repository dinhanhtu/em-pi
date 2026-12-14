// Resolves each tmux pane to an omp target — either a pane directly running
// `omp`, or one running `nvim` with an `omp` process nested inside one of
// its `:terminal` buffers — and gives capture/send operations that work
// identically for both, so callers never branch on how a session is hosted.

import { cropColumns, dropColors } from "./ansi-rows.ts";
import { capturePane, extractCollabLink, sendLiteralLine, type PaneInfo } from "./panes.ts";
import { discoverNvimSockets, listTerminals, readTerminalTail, sendToChannel, terminalWindow } from "./nvim.ts";
import { ProcessTree, listProcesses } from "./proctree.ts";

export type OmpTarget =
  | { kind: "direct"; paneId: string }
  | { kind: "nested"; paneId: string; socket: string; channel: number; buf: number; jobPid: number };

export { extractCollabLink };

export async function resolveOmpTargets(panes: PaneInfo[]): Promise<Map<string, OmpTarget>> {
  const targets = new Map<string, OmpTarget>();

  for (const pane of panes) {
    if (pane.isOmp) targets.set(pane.paneId, { kind: "direct", paneId: pane.paneId });
  }

  const nvimPanes = panes.filter((p) => p.command === "nvim" && !targets.has(p.paneId));
  if (nvimPanes.length === 0) return targets;

  const [processes, sockets] = await Promise.all([listProcesses(), Promise.resolve(discoverNvimSockets())]);
  const tree = new ProcessTree(processes);

  for (const pane of nvimPanes) {
    const ownSockets = sockets.filter((s) => tree.isAncestor(pane.pid, s.pid));
    for (const { socket } of ownSockets) {
      const terminals = await listTerminals(socket);
      const hit = terminals.find((t) => t.jobPid != null && tree.findOmpDescendant(t.jobPid) != null);
      if (hit && hit.channel != null) {
        targets.set(pane.paneId, { kind: "nested", paneId: pane.paneId, socket, channel: hit.channel, buf: hit.buf, jobPid: hit.jobPid! });
        break;
      }
    }
  }

  return targets;
}

/**
 * The pane's recent output. With `color`, a terminal inside nvim gets its colours too: nvim's buffer holds only text, so the
 * rows its window shows are taken from tmux's capture of the pane instead (cropped to the window when it is a split or a
 * float), with the older lines above them as plain text. That needs the window to show the end of the output;
 * otherwise the plain text is returned.
 */
export async function captureTarget(target: OmpTarget, lines = 30, color = false): Promise<string> {
  if (target.kind === "direct") return capturePane(target.paneId, lines, color);
  const plain = await readTerminalTail(target.socket, target.buf, lines);
  if (!color) return plain;
  const win = await terminalWindow(target.socket, target.buf);
  if (!win || !win.atEnd) return plain;
  const rows = (await capturePane(target.paneId, 0, true)).split("\n").slice(win.row - 1, win.row - 1 + win.height);
  if (rows.length < win.height) return plain;
  const framed = win.col === 1 && win.width === win.cols ? rows : rows.map((r) => cropColumns(r, win.col - 1, win.width));
  const shown = framed.map((r) => dropColors(r, win.fg, win.bg));
  const older = plain.split("\n").slice(0, Math.max(0, plain.split("\n").length - win.height));
  return [...older, ...shown].slice(-lines).join("\n");
}

/**
 * Submits a command line to the target's input. For a direct pane this is
 * the same tmux send-keys clear-then-type-then-Enter as before. For a
 * session nested in an nvim `:terminal`, it writes the equivalent raw bytes
 * (Ctrl-U, the command, CR) straight into that buffer's pty channel via
 * nvim's RPC socket — deliberately not tmux send-keys, since that would hit
 * whatever nvim mode/window currently has focus instead of the terminal.
 */
export async function sendCommand(target: OmpTarget, command: string): Promise<boolean> {
  if (target.kind === "direct") {
    await sendLiteralLine(target.paneId, command);
    return true;
  }
  return sendToChannel(target.socket, target.channel, `\x15${command}\r`);
}
