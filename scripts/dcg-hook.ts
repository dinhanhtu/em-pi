#!/usr/bin/env bun
// dcg as a PreToolUse hook for Claude Code and agy, with the same carve-outs omp has (extensions/guard-*.ts). It runs the real
// `dcg` hook first and hands its answer on untouched; only when dcg stopped or asked about a Bash / run_command call and the
// shared rules (runDcgChecked + decide) say the command is fine does it answer "allow" (no output) instead. Anything it cannot
// read, and every error, leaves dcg's own answer standing.

import { spawn } from "node:child_process";
import { homedir } from "node:os";
import { isAbsolute, join } from "node:path";
import { decide, runDcg, runDcgChecked } from "../extensions/guard-dcg.ts";

export interface HookCall {
  command: string;
  /** Where the command runs, when the host said so as an absolute path. */
  cwd?: string;
}

interface HookInput {
  tool_name?: unknown;
  tool_input?: { command?: unknown };
  cwd?: unknown;
  toolCall?: { name?: unknown; args?: { CommandLine?: unknown; Cwd?: unknown } };
  workspacePaths?: unknown;
}

const absolute = (v: unknown): string | undefined => (typeof v === "string" && isAbsolute(v) ? v : undefined);

/** The shell command in a Claude Code (`Bash`) or agy (`run_command`) hook payload; null for any other tool. */
export function hookCall(raw: string): HookCall | null {
  let input: HookInput;
  try {
    input = JSON.parse(raw) as HookInput;
  } catch {
    return null;
  }
  if (input.tool_name === "Bash") {
    const command = input.tool_input?.command;
    return typeof command === "string" && command ? { command, cwd: absolute(input.cwd) } : null;
  }
  if (input.toolCall?.name === "run_command") {
    const command = input.toolCall.args?.CommandLine;
    const roots = Array.isArray(input.workspacePaths) ? input.workspacePaths : [];
    return typeof command === "string" && command ? { command, cwd: absolute(input.toolCall.args?.Cwd) ?? absolute(roots[0]) } : null;
  }
  return null;
}

interface Run {
  stdout: Buffer;
  stderr: Buffer;
  code: number;
}

function runHook(bin: string, stdin: string): Promise<Run | null> {
  return new Promise((resolve) => {
    const child = spawn(bin, [], { stdio: ["pipe", "pipe", "pipe"] });
    const out: Buffer[] = [];
    const err: Buffer[] = [];
    child.stdout.on("data", (d: Buffer) => out.push(d));
    child.stderr.on("data", (d: Buffer) => err.push(d));
    child.on("error", () => resolve(null));
    child.on("close", (code) => resolve({ stdout: Buffer.concat(out), stderr: Buffer.concat(err), code: code ?? 1 }));
    child.stdin.on("error", () => {});
    child.stdin.end(stdin);
  });
}

/** True when dcg's hook answered something other than allow, but the shared rules allow the command. */
export async function carveOutAllows(call: HookCall, bin: string): Promise<boolean> {
  const cwd = call.cwd ?? process.cwd();
  const plain = await runDcg(call.command, cwd, bin);
  if (plain === "missing" || (plain !== "failed" && plain.decision === "allow")) return false;
  const checked = await runDcgChecked(call.command, cwd, bin);
  return decide(checked, call.command, true, call.cwd).kind === "allow";
}

async function main(): Promise<void> {
  // A hook may start with a PATH that lacks ~/.local/bin, where dcg installs.
  const bin = process.env.EM_DCG_BIN ?? Bun.which("dcg") ?? join(homedir(), ".local", "bin", "dcg");
  const stdin = await Bun.stdin.text();
  const hook = await runHook(bin, stdin);
  if (!hook) return;
  const call = hook.stdout.length > 0 ? hookCall(stdin) : null;
  if (call && (await carveOutAllows(call, bin).catch(() => false))) return;
  process.stdout.write(hook.stdout);
  process.stderr.write(hook.stderr);
  process.exitCode = hook.code;
}

if (import.meta.main) await main();
