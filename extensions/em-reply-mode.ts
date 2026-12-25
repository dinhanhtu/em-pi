/**
 * The three output modes (explain, chat, routine; AGENTS.md "Output Mode") as a chip in omp's status line, the same names and
 * colours the phone dashboard shows. A message that opens with a `[mode: …]` tag (the dashboard adds one) sets the mode, and
 * `/mode` sets it by hand. In the terminal the tag is swapped for the same chip (`● Chat`) before the message is sent, because
 * the bracketed text is noise in the transcript and omp has no hook to restyle a user message; the mode then reaches the model as
 * one line of the system prompt. A mode the message does not name itself is told the same way, so the chip is never a label the
 * agent has not been given. Chat is what AGENTS.md assumes with no tag, so on its own it adds nothing.
 */
import type { ExtensionAPI, ExtensionContext } from "@earendil-works/pi-coding-agent";
import {
  DEFAULT_REPLY_MODE,
  REPLY_MODES,
  REPLY_MODE_HINT,
  REPLY_MODE_LABEL,
  type ReplyMode,
  replyModeChip,
  splitReplyMode,
} from "../mobile/web/src/replyMode.ts";

const KEY = "reply-mode";
const COLOR: Record<ReplyMode, string> = { explain: "accent", chat: "success", routine: "warning" };

type Paint = { fg(color: string, text: string): string } | undefined;

/**
 * All three modes as one row, the active one in its colour and the others plain, so the status line always shows the choice the
 * phone offers rather than one word that looks like a setting nobody can see the alternatives of.
 */
export function chips(active: ReplyMode, theme?: Paint): string {
  return REPLY_MODES.map((m) => (m === active ? chip(m, theme) : chip(m))).join("  ");
}

/** The chip as one coloured word; plain when the host gives no theme to paint with. */
export function chip(mode: ReplyMode, theme?: Paint): string {
  const text = replyModeChip(mode);
  return theme ? theme.fg(COLOR[mode], text) : text;
}

/** A background run has nobody to chat with, so it starts as a routine; a person's session starts as chat. */
export function startMode(env: Record<string, string | undefined> = process.env): ReplyMode {
  return env.EM_ROUTINE ? "routine" : DEFAULT_REPLY_MODE;
}

/** The mode a word names (`explain`, `Chat`), else undefined. */
export function parseMode(word: string): ReplyMode | undefined {
  const w = word.trim().toLowerCase();
  return REPLY_MODES.find((m) => m === w);
}

/** What the model is told when the person chose the mode and the message does not carry it. */
export function modeLine(mode: ReplyMode): string {
  return `Output mode for this session: ${mode}. ${REPLY_MODE_HINT[mode]}`;
}

/** omp hands the system prompt over as a list of parts and upstream pi as one string; the result must be the same shape. */
function addLine(base: string | string[], line: string): string | string[] {
  return Array.isArray(base) ? [...base, line] : `${base}\n\n${line}`;
}

const NOTE_FIRST = /^(?:@\S+[ \n]*)*\[/;

export default function replyMode(pi: ExtensionAPI): void {
  let mode = startMode();
  const show = (ctx: ExtensionContext) => ctx.ui.setStatus(KEY, chips(mode, ctx.ui.theme));

  pi.on("session_start", (_event, ctx) => show(ctx));
  pi.on("session_shutdown", (_event, ctx) => ctx.ui.setStatus(KEY, undefined));

  // Only a person at the editor: a routine or rpc client sends the tag to a model that reads it as written.
  pi.on("input", (event, ctx) => {
    if (event.source !== "interactive" || !ctx.hasUI) return { action: "continue" as const };
    const text = event.text.trim();
    const { mode: tagged, body } = splitReplyMode(text);
    // An attached send puts its `@path` refs in front of the note; a chip already in place is left as it is.
    if (!tagged || !NOTE_FIRST.test(text)) return { action: "continue" as const };
    return { action: "transform" as const, text: body ? `${replyModeChip(tagged)} ${body}` : text, images: event.images };
  });

  pi.on("before_agent_start", (event, ctx) => {
    const prompt = event.prompt.trim();
    const tagged = splitReplyMode(prompt).mode;
    if (tagged) {
      mode = tagged;
      show(ctx);
      if (prompt.startsWith("[")) return; // the message states its own mode; AGENTS.md reads the tag
      // The tag was swapped for its chip, which the model has no reason to read as an instruction.
      return { systemPrompt: addLine(event.systemPrompt, modeLine(mode)) as never };
    }
    if (mode === DEFAULT_REPLY_MODE) return;
    return { systemPrompt: addLine(event.systemPrompt, modeLine(mode)) as never };
  });

  pi.registerCommand("mode", {
    description: "Output mode: /mode explain | chat | routine (no argument: next one)",
    getArgumentCompletions: (prefix) =>
      REPLY_MODES.filter((m) => m.startsWith(prefix.trim().toLowerCase())).map((m) => ({
        value: m,
        label: m,
        description: REPLY_MODE_HINT[m],
      })),
    handler: async (args, ctx) => {
      const asked = args.trim() === "" ? REPLY_MODES[(REPLY_MODES.indexOf(mode) + 1) % REPLY_MODES.length] : parseMode(args);
      if (!asked) {
        ctx.ui.notify(`Usage: /mode ${REPLY_MODES.join(" | ")}`, "warning");
        return;
      }
      mode = asked;
      show(ctx);
      ctx.ui.notify(`${REPLY_MODE_LABEL[mode]}: ${REPLY_MODE_HINT[mode]}`, "info");
    },
  });
}
