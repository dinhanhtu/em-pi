import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { existsSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { decide, isExecTool, runDcgChecked } from "./guard-dcg.ts";

// What dcg and cc-safety-net do not rate: skipping git hooks, and a force-push that dcg lets through because it is --force-with-lease.
const FORCE_PUSH_RE = /\bgit\s+push\b[^;&|\n]*\s(--force(?:-with-lease|-if-includes)?|-f)\b/;
const NO_VERIFY_RE = /\bgit\s+(?:commit|push|merge)\b[^;&|\n]*--no-verify\b/;
const MAIN_BRANCHES = /^(main|master|develop|development|trunk|release([/-].*)?|prod(uction)?([/-].*)?)$/i;

function isForceToMain(cmd: string): boolean {
  if (!FORCE_PUSH_RE.test(cmd)) return false;
  const m = cmd.match(/git\s+push\b([^;&|\n]*)/);
  if (!m) return false;
  const args = (m[1] ?? "").trim().split(/\s+/).filter((a) => !a.startsWith("-"));
  // args[0] = remote, args[1] = branch (or refspec)
  const branch = args[1] ?? "";
  const refBranch = branch.includes(":") ? (branch.split(":").pop() ?? "") : branch;
  return !refBranch || MAIN_BRANCHES.test(refBranch.replace(/^refs\/heads\//, ""));
}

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
      if (out?.block) return { block: true, reason: out.reason ?? "Blocked by cc-safety-net." };
    }
    if (event.toolName !== "bash" && !isExecTool(event.toolName)) return;
    const cmd = String((event.input as { command?: unknown } | undefined)?.command ?? "");
    if (!cmd) return;

    if (isForceToMain(cmd)) {
      return { block: true, reason: "Blocked: force-push to a protected branch (main/master/develop/trunk). Push to a feature branch instead." };
    }
    if (NO_VERIFY_RE.test(cmd)) {
      if (!ctx.hasUI) return { block: true, reason: "Blocked: --no-verify is not allowed in headless/auto-approve mode." };
      const ok = await ctx.ui.confirm("Skip git hooks?", `The command uses --no-verify, which bypasses pre-commit/pre-push hooks:\n\n${cmd}\n\nProceed?`);
      if (!ok) return { block: true, reason: "Blocked by user: --no-verify skipped." };
    }

    const result = await runDcgChecked(cmd, ctx.cwd ?? process.cwd(), DCG_BIN);
    if (result === "missing" && !warnedMissing) {
      warnedMissing = true;
      ctx.ui?.notify("dcg is not installed: destructive-command checks are off (see config/guard/README.md)", "warning");
    }
    const action = decide(result, cmd, ctx.hasUI, ctx.cwd ?? process.cwd());
    if (action.kind === "block") return { block: true, reason: action.reason };
    if (action.kind === "notify") ctx.ui?.notify(action.text, "warning");
    if (action.kind === "confirm" && !(await ctx.ui.confirm(action.title, action.body))) return { block: true, reason: action.declined };
  });
}
