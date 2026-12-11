import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { existsSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { decide, isExecTool, runDcgChecked } from "./guard-dcg.ts";
import { NOBODY_TO_ASK, recordBlocked } from "./guard-unattended.ts";
import { tmuxIsolationBlock } from "./guard-tmux.ts";
import { askToAllow, describeCall } from "./routine-gate.ts";

type Handler = (event: unknown, ctx: unknown) => unknown;
const CCSN_PI = process.env.EM_CCSN_PI ?? join(homedir(), "Develop", "guards", "cc-safety-net", "dist", "pi", "index.js");
const DCG_BIN = process.env.EM_DCG_BIN ?? "dcg";

// cc-safety-net's own Pi extension, from our fork. It rates every tool (secret reads, interpreters) and is loaded here so one
// handler decides, with dcg's answer, instead of two extensions each asking the person separately.
const ccsn: Handler[] = [];
if (existsSync(CCSN_PI)) {
  try {
    const mod = (await import(pathToFileURL(CCSN_PI).href)) as { default: (pi: unknown) => void };
    mod.default({ on: (_event: string, h: Handler) => void ccsn.push(h), registerCommand: () => {}, registerTool: () => {} });
  } catch (err) {
    console.warn(`em-safety: cc-safety-net not loaded: ${(err as Error).message}`);
  }
}

export default function emSafety(pi: ExtensionAPI): void {
  let warnedMissing = false;
  pi.on("tool_call", async (event, ctx) => {
    for (const h of ccsn) {
      const out = (await h(event, ctx)) as { block?: boolean; reason?: string } | undefined;
      if (!out?.block) continue;
      const reason = out.reason ?? "Blocked by cc-safety-net.";
      // Nobody is at a routine agent's terminal, but its step has a gate folder: the phone decides, and a "no" or no answer stays a block.
      const said = ctx.hasUI ? null : await askToAllow(describeCall(event.toolName, event.input), reason);
      if (said === "approved") continue;
      return { block: true, reason: said === "denied" ? "Declined by the person on their phone." : reason };
    }
    if (event.toolName !== "bash" && !isExecTool(event.toolName)) return;
    const cmd = String((event.input as { command?: unknown } | undefined)?.command ?? "");
    if (!cmd) return;
    const scratch = tmuxIsolationBlock(cmd);
    if (scratch) return { block: true, reason: scratch };

    const result = await runDcgChecked(cmd, ctx.cwd ?? process.cwd(), DCG_BIN);
    if (result === "missing" && !warnedMissing) {
      warnedMissing = true;
      ctx.ui?.notify("dcg is not installed: destructive-command checks are off (see config/guard/README.md)", "warning");
    }
    const action = decide(result, cmd, ctx.hasUI, ctx.cwd ?? process.cwd());
    if (action.kind === "block") {
      if (!ctx.hasUI && action.reason.startsWith(NOBODY_TO_ASK)) {
        // A routine's agent has nobody at a terminal, but its step has a gate folder: the phone asks the person instead.
        const said = await askToAllow(cmd, action.reason);
        if (said === "approved") return;
        if (said === "denied") return { block: true, reason: "Declined by the person on their phone." };
        recordBlocked(cmd, action.reason);
      }
      return { block: true, reason: action.reason };
    }
    if (action.kind === "notify") ctx.ui?.notify(action.text, "warning");
    if (action.kind === "confirm" && !(await ctx.ui.confirm(action.title, action.body))) return { block: true, reason: action.declined };
  });
}
