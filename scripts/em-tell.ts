#!/usr/bin/env bun
/**
 * em-tell — pass a command to another agent pane through the em-pi dashboard ("tell raspberry to run the tests").
 *   bun scripts/em-tell.ts [--send] <words>   forward (--send: even when "send without asking" is off), print where it went
 *   bun scripts/em-tell.ts --claude-hook      Claude Code's UserPromptSubmit hook: reads {prompt} on stdin
 * The pane the words were typed in is $TMUX_PANE, so a command naming that pane is not forwarded.
 */
import { looksLikeTell } from "../mobile/tell-verb.ts";
import { askTell, wentTo, type TellAnswer } from "../extensions/tell-client.ts";

const SELF = "bun /home/travis/Develop/em-pi/scripts/em-tell.ts";
const shellQuote = (s: string) => `'${s.replace(/'/g, `'\\''`)}'`;

/** What Claude Code's UserPromptSubmit hook prints for a prompt, or "" to let the prompt through unchanged. */
export function hookOutput(prompt: string, found: TellAnswer | null): string {
  if (!found || found.kind === "none" || found.kind === "self") return "";
  if (found.kind === "ambiguous") return JSON.stringify({ decision: "block", reason: `That could be ${found.names.join(" or ")}: say which.` });
  const done = wentTo(found);
  if (done) return JSON.stringify({ decision: "block", reason: done });
  if (found.kind === "start" && found.paneId) return JSON.stringify({ decision: "block", reason: found.reason ?? "Not sent." }); // already started: a second --send would start another
  // Not sent (the switch is off, or the target refused): the hook cannot ask, so Claude asks the person and sends on a yes.
  const target = found.kind === "match" ? `the agent pane "${found.name}"` : found.kind === "start" ? `the project "${found.project}", where no agent runs yet (sending starts omp there)` : "another agent pane";
  const why = found.kind === "error" ? ` (the dashboard said: ${found.error})` : "";
  const run = found.kind === "match" || found.kind === "start" ? `${SELF} --send ${shellQuote(prompt)}` : "";
  return JSON.stringify({
    hookSpecificOutput: {
      hookEventName: "UserPromptSubmit",
      additionalContext: `The user's message is a command for ${target}, not for you${why}. Do not do the work in this pane. ${run ? `Ask the user to confirm, and on a yes run: ${run}` : "Tell the user it could not be forwarded."}`,
    },
  });
}

async function main(argv: string[]) {
  const from = process.env.TMUX_PANE;
  if (argv.includes("--claude-hook")) {
    const input: unknown = JSON.parse(await Bun.stdin.text().catch(() => "null") || "null");
    const prompt = typeof input === "object" && input !== null && "prompt" in input && typeof input.prompt === "string" ? input.prompt : "";
    if (!looksLikeTell(prompt)) return;
    const out = hookOutput(prompt, await askTell(prompt, from, false));
    if (out) process.stdout.write(out);
    return;
  }
  const send = argv.includes("--send");
  const text = argv.filter((a) => a !== "--send").join(" ").trim();
  if (!text) return void console.error("usage: em-tell [--send] tell <pane> to <message>");
  const found = await askTell(text, from, send);
  if (!found) return void console.error("The dashboard is not reachable (no token, or it is not running).");
  const done = wentTo(found);
  if (done) console.log(done);
  else if (found.kind === "match" || found.kind === "start") console.log(`${found.kind === "match" ? `Ready for ${found.name}` : `Would start omp in ${found.project}`}: ${found.text} (not sent: use --send)${found.kind === "start" && found.reason ? `. ${found.reason}` : ""}`);
  else if (found.kind === "ambiguous") console.log(`That could be ${found.names.join(" or ")}.`);
  else if (found.kind === "error") console.error(found.error);
  else console.log("No agent pane is named in that.");
}

if (import.meta.main) await main(process.argv.slice(2));
