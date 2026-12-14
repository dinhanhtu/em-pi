import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { Type } from "typebox";
import { text } from "../utils.ts";
import { run, withTmpFile } from "./shared.ts";

export function registerWaTools(pi: ExtensionAPI) {
  pi.registerTool({
    name: "wa_send",
    label: "WhatsApp Send",
    description:
      "Send a WhatsApp message to a group (partial name match) or a DM (phone number). " +
      "Session persists in ~/.config/whatsapp-web/session — run wa --setup if expired.",
    promptSnippet: "wa_send(group, message) | wa_send(dm, message)",
    promptGuidelines: [
      "Use group for group chats (partial name match, case-insensitive).",
      "Use dm with full international phone number e.g. '6591234567' (no +).",
      "Provide exactly one of group or dm.",
      "For long multiline messages pass the full text in message — newlines are preserved.",
    ],
    parameters: Type.Object({
      group: Type.Optional(Type.String({ description: "Partial group name to match" })),
      dm: Type.Optional(Type.String({ description: "Phone number for 1:1 DM (digits only, with country code)" })),
      message: Type.String({ description: "Message text to send" }),
    }),
    execute: async (_id, params, signal) => {
      if (!params.group && !params.dm) return text("Provide either group or dm.");
      const target = params.group
        ? ["--group", params.group]
        : ["--dm", params.dm!];
      const { ok, out } = withTmpFile(params.message, (p) =>
        run("wa", [...target, "--file", p], 30_000, signal)
      );
      return text(ok ? `✓ Sent.\n${out}` : `✗ Failed:\n${out}`);
    },
  });

  pi.registerTool({
    name: "wa_read",
    label: "WhatsApp Read",
    description: "Read recent messages from a WhatsApp group.",
    promptSnippet: "wa_read(group, limit?)",
    promptGuidelines: ["limit defaults to 20 messages."],
    parameters: Type.Object({
      group: Type.String({ description: "Partial group name to match" }),
      limit: Type.Optional(Type.Number({ description: "Number of recent messages (default 20)" })),
    }),
    execute: async (_id, params, signal) => {
      const n = String(params.limit ?? 20);
      const { ok, out } = run("wa", ["--group", params.group, "--read", n], 30_000, signal);
      return text(ok ? out : `✗ Failed:\n${out}`);
    },
  });

  pi.registerTool({
    name: "wa_list_groups",
    label: "WhatsApp List Groups",
    description: "List all WhatsApp groups the account belongs to.",
    promptSnippet: "wa_list_groups()",
    promptGuidelines: ["Use to find the exact group name before wa_send."],
    parameters: Type.Object({}),
    execute: async (_id, _params, signal) => {
      const { ok, out } = run("wa", ["--list-groups"], 30_000, signal);
      return text(ok ? out : `✗ Failed:\n${out}`);
    },
  });
}
