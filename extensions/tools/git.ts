import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { spawnSync } from "child_process";
import { Type } from "typebox";
import { text } from "./utils.ts";

export function registerGitTools(pi: ExtensionAPI) {
  // ── git_log ───────────────────────────────────────────────────────────────
  pi.registerTool({
    name: "git_log",
    label: "Git Log",
    description:
      "Show git commit history in a structured format. Cleaner than bash+git log for the model to parse.",
    promptSnippet: "git_log(limit?, path?, branch?, oneline?)",
    promptGuidelines: [
      "Use git_log to understand recent changes, find a commit hash, or audit what changed in a file.",
      "Set oneline:true for a compact list; omit for full subject+author+date per commit.",
      "path filters commits to those touching a specific file or directory.",
    ],
    parameters: Type.Object({
      limit: Type.Optional(Type.Number({ description: "Max commits to show (default 20)" })),
      path: Type.Optional(Type.String({ description: "Show only commits touching this file/directory" })),
      branch: Type.Optional(Type.String({ description: "Branch or ref (default: current HEAD)" })),
      oneline: Type.Optional(Type.Boolean({ description: "Compact one-line-per-commit format" })),
      since: Type.Optional(Type.String({ description: "Show commits after this date, e.g. '2 weeks ago'" })),
    }),
    execute: async (_id, params, signal) => {
      const limit = params.limit ?? 20;
      const format = params.oneline
        ? "--oneline"
        : "--format=%H%n  Author: %an <%ae>%n  Date:   %ad%n  %s%n";

      const args = ["log", format, `-${limit}`];
      if (params.branch) args.push(params.branch);
      if (params.since) args.push(`--since=${params.since}`);
      if (params.path) args.push("--", params.path);

      const result = spawnSync("git", args, {
        cwd: process.cwd(),
        encoding: "utf-8",
        maxBuffer: 512 * 1024,
        signal,
      });

      if (result.error) return text(`Error running git: ${result.error.message}`);
      if (result.status !== 0) {
        return text(`git log error:\n${(result.stderr ?? "").trim()}`);
      }

      const output = (result.stdout ?? "").trim();
      return text(output || "(no commits)");
    },
  });

  // ── git_diff ──────────────────────────────────────────────────────────────
  pi.registerTool({
    name: "git_diff",
    label: "Git Diff",
    description:
      "Show git diff — staged, unstaged, or between refs. Structured and truncated for model consumption.",
    promptSnippet: "git_diff(staged?, ref?, path?, stat?)",
    promptGuidelines: [
      "Use git_diff to review what changed before committing or to understand a specific ref diff.",
      "staged:true shows only staged changes (equivalent to git diff --cached).",
      "stat:true shows a file-level summary (lines changed) without full patch content.",
      "ref can be a commit hash, branch name, or range like 'main..HEAD'.",
    ],
    parameters: Type.Object({
      staged: Type.Optional(Type.Boolean({ description: "Show staged changes only (git diff --cached)" })),
      ref: Type.Optional(Type.String({ description: "Commit, branch, or range to diff against, e.g. 'main' or 'abc123..HEAD'" })),
      path: Type.Optional(Type.String({ description: "Limit diff to this file or directory" })),
      stat: Type.Optional(Type.Boolean({ description: "Show stat summary only (no full patch)" })),
    }),
    execute: async (_id, params, signal) => {
      const args = ["diff"];
      if (params.staged) args.push("--cached");
      if (params.stat) args.push("--stat");
      if (params.ref) args.push(params.ref);
      if (params.path) args.push("--", params.path);

      const result = spawnSync("git", args, {
        cwd: process.cwd(),
        encoding: "utf-8",
        maxBuffer: 1024 * 1024,
        signal,
      });

      if (result.error) return text(`Error running git: ${result.error.message}`);
      if (result.status !== 0) {
        return text(`git diff error:\n${(result.stderr ?? "").trim()}`);
      }

      const output = (result.stdout ?? "").trim();
      if (!output) return text("No changes.");

      const lines = output.split("\n");
      const truncated = lines.length > 600;
      return text(truncated ? lines.slice(0, 600).join("\n") + `\n… (${lines.length} lines total, showing 600)` : output);
    },
  });
}
