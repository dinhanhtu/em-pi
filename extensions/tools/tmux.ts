import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { spawnSync } from "child_process";
import { Type } from "typebox";
import { text } from "./utils.ts";

export function registerTmuxTools(pi: ExtensionAPI) {
  // ── tmux_run ──────────────────────────────────────────────────────────────
  pi.registerTool({
    name: "tmux_run",
    label: "Tmux Run",
    description:
      "Spawn a shell command in a background tmux pane and return the pane ID. Use tmux_capture to read its output later.",
    promptSnippet: "tmux_run(command, name?)",
    promptGuidelines: [
      "Use tmux_run to start long-running processes (dev servers, watchers, builds) without blocking.",
      "Returns a pane ID like 'em-tools:0.1' — pass it to tmux_capture to read output.",
      "name sets the tmux window name for easy identification.",
    ],
    parameters: Type.Object({
      command: Type.String({ description: "Shell command to run in the background pane" }),
      name: Type.Optional(Type.String({ description: "Window name (default: 'pi-bg')" })),
    }),
    execute: async (_id, params, signal) => {
      const windowName = params.name ?? "pi-bg";
      const sessionName = `pi-tools-${Date.now()}`;

      // Create a new detached tmux session with the command
      const result = spawnSync(
        "tmux",
        ["new-session", "-d", "-s", sessionName, "-n", windowName, params.command],
        { encoding: "utf-8", signal }
      );

      if (result.error) return text(`Error running tmux: ${result.error.message}`);
      if (result.status !== 0) {
        return text(`tmux error (status ${result.status})\n${(result.stderr ?? "").trim()}`);
      }

      const paneId = `${sessionName}:${windowName}.0`;
      return text(`Started in tmux pane: ${paneId}\nUse tmux_capture(paneId: "${paneId}") to read output.`);
    },
  });

  // ── tmux_capture ──────────────────────────────────────────────────────────
  pi.registerTool({
    name: "tmux_capture",
    label: "Tmux Capture",
    description:
      "Capture current output from a tmux pane. Use after tmux_run to read command output.",
    promptSnippet: "tmux_capture(paneId)",
    promptGuidelines: [
      "Pass the paneId returned by tmux_run.",
      "Call repeatedly to poll for completion — look for shell prompt or process exit marker.",
      "Output is the last N lines of the pane's scrollback buffer.",
    ],
    parameters: Type.Object({
      paneId: Type.String({ description: "Tmux pane ID returned by tmux_run, e.g. 'pi-tools-123:pi-bg.0'" }),
      lines: Type.Optional(Type.Number({ description: "Number of lines to capture from the end (default 100)" })),
    }),
    execute: async (_id, params, signal) => {
      const lineCount = params.lines ?? 100;
      const result = spawnSync(
        "tmux",
        ["capture-pane", "-p", "-t", params.paneId, "-S", String(-lineCount)],
        { encoding: "utf-8", signal }
      );

      if (result.error) return text(`Error running tmux: ${result.error.message}`);
      if (result.status !== 0) {
        return text(`tmux error: pane '${params.paneId}' not found or session ended.\n${(result.stderr ?? "").trim()}`);
      }

      const output = (result.stdout ?? "").trim();
      return text(output || "(pane is empty)");
    },
  });

  // ── notify ────────────────────────────────────────────────────────────────
  pi.registerTool({
    name: "notify",
    label: "Notify",
    description:
      "Send a desktop notification via notify-send. Use to alert the user when a long background task finishes.",
    promptSnippet: "notify(title, body?)",
    promptGuidelines: [
      "Use notify after tmux_run completes, or at the end of a long implementation task.",
      "Keep title short (≤60 chars). body is optional detail.",
    ],
    parameters: Type.Object({
      title: Type.String({ description: "Notification title" }),
      body: Type.Optional(Type.String({ description: "Notification body text" })),
      urgency: Type.Optional(Type.String({ description: "Urgency level: low, normal, critical (default: normal)" })),
    }),
    execute: async (_id, params, signal) => {
      const args = ["--urgency", params.urgency ?? "normal", params.title];
      if (params.body) args.push(params.body);

      const result = spawnSync("notify-send", args, { encoding: "utf-8", signal });

      if (result.error) return text(`Error running notify-send: ${result.error.message}`);
      if (result.status !== 0) {
        return text(`notify-send error (status ${result.status})\n${(result.stderr ?? "").trim()}`);
      }
      return text(`Notification sent: "${params.title}"`);
    },
  });
}
