import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { Type } from "typebox";
import { text } from "../utils.ts";
import { run, withTmpFile } from "./shared.ts";

export function registerTeamsTools(pi: ExtensionAPI) {
  pi.registerTool({
    name: "teams_send",
    label: "Teams Send",
    description:
      "Send a message to a Microsoft Teams channel or 1:1 DM. " +
      "Uses MSAL token from ~/.config/ms-token.json — run teams --setup if expired.",
    promptSnippet: "teams_send(team, channel, message) | teams_send(dm, message)",
    promptGuidelines: [
      "For channels: provide both team and channel (partial match).",
      "For DMs: provide dm with the person's display name.",
      "Omit team/channel when sending a DM.",
    ],
    parameters: Type.Object({
      team: Type.Optional(Type.String({ description: "Team name (partial match)" })),
      channel: Type.Optional(Type.String({ description: "Channel name (partial match)" })),
      dm: Type.Optional(Type.String({ description: "Display name for 1:1 DM" })),
      message: Type.String({ description: "Message text" }),
    }),
    execute: async (_id, params, signal) => {
      if (!params.dm && (!params.team || !params.channel)) {
        return text("Provide either dm, or both team + channel.");
      }
      const target = params.dm
        ? ["--dm", params.dm]
        : ["--team", params.team!, "--channel", params.channel!];
      const { ok, out } = withTmpFile(params.message, (p) =>
        run("teams", ["--send", ...target, "--file", p], 30_000, signal)
      );
      return text(ok ? `✓ Sent.\n${out}` : `✗ Failed:\n${out}`);
    },
  });

  pi.registerTool({
    name: "teams_read",
    label: "Teams Read",
    description: "Read recent messages from a Teams channel or DM.",
    promptSnippet: "teams_read(team, channel, limit?) | teams_read(dm, limit?)",
    promptGuidelines: ["limit defaults to 20."],
    parameters: Type.Object({
      team: Type.Optional(Type.String({ description: "Team name (partial match)" })),
      channel: Type.Optional(Type.String({ description: "Channel name (partial match)" })),
      dm: Type.Optional(Type.String({ description: "Display name for 1:1 DM" })),
      limit: Type.Optional(Type.Number({ description: "Number of recent messages (default 20)" })),
    }),
    execute: async (_id, params, signal) => {
      const target = params.dm
        ? ["--dm", params.dm]
        : ["--team", params.team ?? "", "--channel", params.channel ?? ""];
      const args = ["--read", ...target, "--limit", String(params.limit ?? 20)];
      const { ok, out } = run("teams", args, 30_000, signal);
      return text(ok ? out : `✗ Failed:\n${out}`);
    },
  });

  pi.registerTool({
    name: "teams_reply",
    label: "Teams Reply",
    description: "Reply to a specific Teams message thread.",
    promptSnippet: "teams_reply(team, channel, thread, message)",
    promptGuidelines: ["thread is the message ID returned by teams_read or teams_send."],
    parameters: Type.Object({
      team: Type.String({ description: "Team name (partial match)" }),
      channel: Type.String({ description: "Channel name (partial match)" }),
      thread: Type.String({ description: "Message ID to reply to" }),
      message: Type.String({ description: "Reply text" }),
    }),
    execute: async (_id, params, signal) => {
      const { ok, out } = withTmpFile(params.message, (p) =>
        run(
          "teams",
          ["--reply", "--team", params.team, "--channel", params.channel,
           "--thread", params.thread, "--file", p],
          30_000, signal
        )
      );
      return text(ok ? `✓ Replied.\n${out}` : `✗ Failed:\n${out}`);
    },
  });

  pi.registerTool({
    name: "teams_list",
    label: "Teams List",
    description: "List Teams teams or channels (for finding exact names).",
    promptSnippet: "teams_list(type?) — 'teams' or 'channels'",
    promptGuidelines: [
      "type='teams' lists all teams. type='channels' requires team to be set.",
      "Defaults to listing teams.",
    ],
    parameters: Type.Object({
      type: Type.Optional(Type.Union([Type.Literal("teams"), Type.Literal("channels")])),
      team: Type.Optional(Type.String({ description: "Team name when listing channels" })),
    }),
    execute: async (_id, params, signal) => {
      const args = params.type === "channels" && params.team
        ? ["--list-channels", "--team", params.team]
        : ["--list-teams"];
      const { ok, out } = run("teams", args, 30_000, signal);
      return text(ok ? out : `✗ Failed:\n${out}`);
    },
  });
}
