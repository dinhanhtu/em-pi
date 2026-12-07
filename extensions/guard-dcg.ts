// Client for dcg (Destructive Command Guard): asks it about one shell command and turns its answer into what the agent host
// should do. Kept apart from the extension so the mapping can be tested without an agent.

import { spawn } from "node:child_process";
import { REMOVAL_RULE, isIsolatedContainerRun } from "./guard-container.ts";
import { UNPARSED_HEREDOC_RULE, splitQuotedHeredocs, withPlainBody, withoutDataHeredocs } from "./guard-heredoc.ts";
import { INLINE_LAUNCHER_RULE, isPlainNodeEval } from "./guard-node.ts";
import { isProjectRemoval } from "./guard-rm.ts";
import { withoutSafeSegments } from "./guard-segments.ts";
import { NOBODY_TO_ASK } from "./guard-unattended.ts";

export type DcgDecision = "allow" | "ask" | "deny" | "warn" | "log";
export interface DcgVerdict {
  decision: DcgDecision;
  reason: string;
  rule: string | null;
}
export type DcgResult = DcgVerdict | "missing" | "failed";

const DECISIONS = new Set<string>(["allow", "ask", "deny", "warn", "log"]);

/** dcg's `--robot test --format json` output, or null when it is not a verdict. */
export function parseDcg(stdout: string): DcgVerdict | null {
  try {
    const j = JSON.parse(stdout) as { decision?: unknown; reason?: unknown; rule_id?: unknown };
    if (typeof j.decision !== "string" || !DECISIONS.has(j.decision)) return null;
    return { decision: j.decision as DcgDecision, reason: typeof j.reason === "string" ? j.reason : "", rule: typeof j.rule_id === "string" ? j.rule_id : null };
  } catch {
    return null;
  }
}

/** The command goes in on stdin, so quoting in it can never reach dcg's own argument parsing. */
export function runDcg(command: string, cwd: string, bin = "dcg", timeoutMs = 5000): Promise<DcgResult> {
  return new Promise((resolve) => {
    const child = spawn(bin, ["--robot", "test", "--stdin", "--agent", "omp", "--dialect", "posix", "--format", "json"], { cwd, stdio: ["pipe", "pipe", "ignore"], timeout: timeoutMs, killSignal: "SIGKILL" });
    let out = "";
    child.stdout.on("data", (d: Buffer) => (out += d.toString()));
    child.on("error", (err: NodeJS.ErrnoException) => resolve(err.code === "ENOENT" ? "missing" : "failed"));
    child.on("close", () => resolve(parseDcg(out) ?? "failed"));
    child.stdin.on("error", () => {}); // dcg may exit before reading all of a huge command
    child.stdin.end(command);
  });
}

/** True for a dcg answer that is only "I could not read this": it gave up, or asked about a script it cannot verify (heredoc text, an inline launcher). */
const unread = (r: DcgResult): boolean =>
  r === "failed" || (typeof r !== "string" && r.decision === "ask" && r.rule !== null && (UNPARSED_HEREDOC_RULE.test(r.rule) || r.rule === INLINE_LAUNCHER_RULE));

const UNVERIFIED: DcgVerdict = { decision: "allow", reason: "", rule: null };

/** One piece of a split command; a python/node heredoc dcg cannot read because of a backtick or backslash is read again with those made plain. */
async function runPiece(piece: string, cwd: string, bin: string, timeoutMs: number): Promise<DcgResult> {
  const r = await runDcg(piece, cwd, bin, timeoutMs);
  const plain = unread(r) ? withPlainBody(piece) : null;
  return plain === null ? r : runDcg(plain, cwd, bin, timeoutMs);
}

/**
 * runDcg, plus second looks when dcg asked or could not read the command. Text a command only writes into a file
 * (guard-heredoc.ts) is not part of what it runs, and so are a `mv` inside ~/.cargo/bin, ~/.local/bin or ~/Develop and an `rm` below /tmp
 * (guard-segments.ts). Where dcg still cannot read it, the shell part and each quoted heredoc body are
 * judged apart, so a real rule hit in any piece still stops it. What no piece can show is allowed: dcg is here to stop removals
 * and the like that it can see, not to ask about every script it cannot parse.
 */
export async function runDcgChecked(command: string, cwd: string, bin = "dcg", timeoutMs = 5000): Promise<DcgResult> {
  const first = await runDcg(command, cwd, bin, timeoutMs);
  if (first === "missing" || (first !== "failed" && first.decision !== "ask")) return first;
  const rest = withoutSafeSegments(withoutDataHeredocs(command), cwd);
  const second = rest === command ? first : await runDcg(rest, cwd, bin, timeoutMs);
  if (!unread(second)) return second;
  const split = splitQuotedHeredocs(command);
  if (!split) return UNVERIFIED;
  const parts = await Promise.all([split.shell, ...split.heredocs].map((c) => runPiece(c, cwd, bin, timeoutMs)));
  return parts.find((p) => !unread(p) && (typeof p === "string" || p.decision !== "allow")) ?? UNVERIFIED;
}

/** MCP tools that run a shell command somewhere else (ai-hub and em, with or without an `mcp__server_` prefix); their `command` is checked like a bash call's. */
export const isExecTool = (name: string): boolean => /(^|_)(ssh_run|tmux_run|podman_exec|container_exec)$/.test(name);

export type Action = { kind: "allow" } | { kind: "notify"; text: string } | { kind: "block"; reason: string } | { kind: "confirm"; title: string; body: string; declined: string };

/**
 * deny always blocks; ask becomes a confirmation where a person can answer and a block where nobody can, except that removing
 * files inside the working folder `cwd` is allowed (guard-rm.ts), as is a plain `node -e` with literal values that dcg only
 * could not read as one line (guard-node.ts), or an rm inside a `podman run` that cannot reach the host (guard-container.ts,
 * even where dcg would deny it); a dcg that could not answer is treated as ask.
 */
export function decide(result: DcgResult, command: string, hasUI: boolean, cwd?: string): Action {
  if (result === "missing") return { kind: "allow" };
  const v: DcgVerdict = result === "failed" ? { decision: "ask", reason: "dcg did not answer in time, so this command was not checked.", rule: null } : result;
  const why = [v.rule && `[${v.rule}]`, v.reason].filter(Boolean).join(" ");
  if (result !== "failed" && v.rule && REMOVAL_RULE.test(v.rule) && isIsolatedContainerRun(command)) return { kind: "allow" };
  if (v.decision === "deny") return { kind: "block", reason: `Blocked by dcg ${why}` };
  if (v.decision === "warn") return { kind: "notify", text: `dcg warns: ${why}` };
  if (v.decision !== "ask") return { kind: "allow" };
  if (result !== "failed" && cwd && isProjectRemoval(command, cwd)) return { kind: "allow" };
  if (result !== "failed" && v.rule === INLINE_LAUNCHER_RULE && isPlainNodeEval(command)) return { kind: "allow" };
  if (!hasUI) return { kind: "block", reason: `${NOBODY_TO_ASK}: ${why}` };
  return { kind: "confirm", title: "Run this command?", body: `${command}\n\n${why}`, declined: `Declined by you: ${why}` };
}

// omp loads every file in this directory as an extension and refuses one without a factory; this module is only a library for em-safety.ts.
export default function guardDcg(): void {}
