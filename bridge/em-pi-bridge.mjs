#!/usr/bin/env node
/**
 * em-pi-bridge — drives Pi in RPC mode from em's task list.
 *
 * Flow:
 *   1. Read em's current feature task list via `em tasks --json`
 *   2. Spawn Pi in --rpc mode
 *   3. Stream one JSONL message per SDD stage to Pi's stdin
 *   4. Collect Pi's structured output and write completions back via `em task update`
 *
 * Usage:
 *   node bridge/em-pi-bridge.mjs <feature-slug> [--provider anthropic] [--model claude-sonnet-4-6]
 *   node bridge/em-pi-bridge.mjs --status          # show last run status
 *
 * RPC protocol (Pi JSONL over stdin/stdout):
 *   Input:  { "type": "message", "role": "user", "content": "..." }
 *   Output: { "type": "content_delta", "text": "..." }
 *           { "type": "tool_use", "name": "...", "input": {...} }
 *           { "type": "done", "usage": { "input_tokens": N, "output_tokens": N } }
 *           { "type": "error", "message": "..." }
 */

import { spawn } from "child_process";
import { createInterface } from "readline";
import { execSync } from "child_process";

// ─── CLI args ──────────────────────────────────────────────────────────────

const args = process.argv.slice(2);
const slug = args.find((a) => !a.startsWith("--"));
const providerFlag = args.indexOf("--provider");
const modelFlag = args.indexOf("--model");
const provider = providerFlag !== -1 ? args[providerFlag + 1] : undefined;
const model = modelFlag !== -1 ? args[modelFlag + 1] : undefined;
const statusMode = args.includes("--status");

if (!slug && !statusMode) {
  console.error("Usage: em-pi-bridge <feature-slug> [--provider P] [--model M]");
  console.error("       em-pi-bridge --status");
  process.exit(1);
}

// ─── Status mode ──────────────────────────────────────────────────────────

if (statusMode) {
  try {
    const status = execSync("em orchestrate --status --json", { encoding: "utf-8" });
    console.log(JSON.parse(status));
  } catch {
    console.log("No active orchestration run.");
  }
  process.exit(0);
}

// ─── Load em task list ────────────────────────────────────────────────────

console.log(`[em-pi-bridge] Loading tasks for feature: ${slug}`);

let tasks;
try {
  const raw = execSync(`em tasks --feature ${slug} --json`, { encoding: "utf-8" });
  tasks = JSON.parse(raw);
} catch (err) {
  console.error(`[em-pi-bridge] Failed to load tasks: ${err.message}`);
  process.exit(1);
}

if (!tasks || tasks.length === 0) {
  console.log(`[em-pi-bridge] No tasks found for feature ${slug}. Nothing to do.`);
  process.exit(0);
}

const todoTasks = tasks.filter((t) => t.status === "todo" || t.status === "in_progress");
console.log(`[em-pi-bridge] Found ${todoTasks.length} tasks to implement.`);

// ─── Spawn Pi in RPC mode ─────────────────────────────────────────────────

const piArgs = ["--rpc"];
if (provider) piArgs.push("--provider", provider);
if (model) piArgs.push("--model", model);

console.log(`[em-pi-bridge] Spawning: pi ${piArgs.join(" ")}`);

const pi = spawn("pi", piArgs, {
  stdio: ["pipe", "pipe", "inherit"],
});

const rl = createInterface({ input: pi.stdout });
let buffer = "";
let usage = { input_tokens: 0, output_tokens: 0 };
let currentTaskId = null;

// ─── RPC output handler ───────────────────────────────────────────────────

rl.on("line", (line) => {
  if (!line.trim()) return;

  let event;
  try {
    event = JSON.parse(line);
  } catch {
    // Non-JSON output (e.g. Pi startup banner) — print and continue
    process.stdout.write(line + "\n");
    return;
  }

  switch (event.type) {
    case "content_delta":
      buffer += event.text ?? "";
      process.stdout.write(event.text ?? "");
      break;

    case "tool_use":
      // Pi is calling a tool — log for visibility
      process.stdout.write(`\n[tool: ${event.name}]\n`);
      break;

    case "done":
      if (event.usage) {
        usage.input_tokens += event.usage.input_tokens ?? 0;
        usage.output_tokens += event.usage.output_tokens ?? 0;
      }
      // Mark current task complete in em
      if (currentTaskId) {
        try {
          execSync(`em task update ${currentTaskId} --status done`, { stdio: "inherit" });
          console.log(`\n[em-pi-bridge] Task ${currentTaskId} marked done.`);
        } catch (err) {
          console.error(`[em-pi-bridge] Could not update task ${currentTaskId}: ${err.message}`);
        }
      }
      buffer = "";
      break;

    case "error":
      console.error(`\n[em-pi-bridge] Pi error: ${event.message}`);
      if (currentTaskId) {
        try {
          execSync(`em task update ${currentTaskId} --status failed`, { stdio: "inherit" });
        } catch {}
      }
      break;
  }
});

// ─── Send tasks to Pi ─────────────────────────────────────────────────────

async function send(message) {
  return new Promise((resolve) => {
    const payload = JSON.stringify({ type: "message", role: "user", content: message });
    pi.stdin.write(payload + "\n");

    // Wait for "done" event before sending next message
    const handler = (line) => {
      let event;
      try {
        event = JSON.parse(line);
      } catch {
        return;
      }
      if (event.type === "done" || event.type === "error") {
        rl.off("line", handler);
        resolve(event);
      }
    };
    rl.on("line", handler);
  });
}

async function run() {
  // Inject context: workspace constitution + rules
  await send(
    `You are implementing feature "${slug}" in an AI Workspace project using the SDD pipeline.
Read the project constitution from specs/constitution.md and code quality rules from .ai-workspace/rules.json before proceeding.
Reply with "Ready." when loaded.`
  );

  // Implement each todo task
  for (const task of todoTasks) {
    currentTaskId = task.id;
    console.log(`\n[em-pi-bridge] → Task ${task.id}: ${task.title}`);

    await send(
      `Implement the following task from the em task tracker:\n\n` +
        `ID: ${task.id}\n` +
        `Title: ${task.title}\n` +
        `Description: ${task.description ?? "(none)"}\n` +
        `Files: ${(task.files ?? []).join(", ") || "(auto-discover)"}\n\n` +
        `When done: commit with a conventional commit message scoped to "${slug}". ` +
        `Reply with a one-sentence summary of what you changed.`
    );
  }

  // Final lint + security pass
  await send(
    `All tasks implemented. Now run:\n` +
      `1. ws-lint — fix any formatting issues\n` +
      `2. ws-security-check — report any OWASP issues (do not fix silently)\n` +
      `Reply with "Done." when clean.`
  );

  pi.stdin.end();
}

run().catch((err) => {
  console.error(`[em-pi-bridge] Fatal: ${err.message}`);
  pi.stdin.end();
  process.exit(1);
});

pi.on("close", (code) => {
  console.log(`\n[em-pi-bridge] Pi exited (code ${code})`);
  console.log(
    `[em-pi-bridge] Tokens used — input: ${usage.input_tokens}, output: ${usage.output_tokens}`
  );
  process.exit(code ?? 0);
});
