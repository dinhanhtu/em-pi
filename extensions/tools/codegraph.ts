import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { spawnSync } from "child_process";
import { Type } from "typebox";
import { text } from "./utils.ts";

export function registerCodegraphTools(pi: ExtensionAPI) {
  // ── codegraph: fn_impact ──────────────────────────────────────────────────
  pi.registerTool({
    name: "codegraph_fn_impact",
    label: "Codegraph Function Impact",
    description:
      "Show what functions break if a given function changes. Fast function-level blast radius from the local codegraph.",
    promptSnippet: "codegraph_fn_impact(name)",
    promptGuidelines: [
      "Use codegraph_fn_impact before editing a function to see direct callers.",
      "Complements gitnexus_impact — codegraph is faster and works offline.",
    ],
    parameters: Type.Object({
      name: Type.String({ description: "Function name to analyze" }),
    }),
    execute: async (_id, params, signal) => {
      const r = spawnSync("codegraph", ["fn-impact", params.name], {
        cwd: process.cwd(),
        encoding: "utf-8",
        timeout: 15000,
        signal,
      });
      if (r.error) return text(`Error running codegraph: ${r.error.message}`);
      const out = (r.stdout ?? "").trim();
      if (r.status !== 0 && !out) return text(`codegraph fn-impact error:\n${(r.stderr ?? "").trim()}`);
      return text(out || "No impact data.");
    },
  });

  // ── codegraph: context ────────────────────────────────────────────────────
  pi.registerTool({
    name: "codegraph_context",
    label: "Codegraph Context",
    description:
      "Full context for a function: source, deps, callers, tests, and signature from the local codegraph.",
    promptSnippet: "codegraph_context(name)",
    promptGuidelines: [
      "Use codegraph_context to read a function's source + callers in one call.",
      "Prefer this over reading the raw file when you only need one function's context.",
    ],
    parameters: Type.Object({
      name: Type.String({ description: "Function name" }),
    }),
    execute: async (_id, params, signal) => {
      const r = spawnSync("codegraph", ["context", params.name], {
        cwd: process.cwd(),
        encoding: "utf-8",
        timeout: 15000,
        signal,
      });
      if (r.error) return text(`Error running codegraph: ${r.error.message}`);
      const out = (r.stdout ?? "").trim();
      if (r.status !== 0 && !out) return text(`codegraph context error:\n${(r.stderr ?? "").trim()}`);
      return text(out || "No context found.");
    },
  });

  // ── codegraph: where ──────────────────────────────────────────────────────
  pi.registerTool({
    name: "codegraph_where",
    label: "Codegraph Where",
    description: "Fast symbol lookup: find where a function, class, or variable is defined.",
    promptSnippet: "codegraph_where(name)",
    promptGuidelines: [
      "Use codegraph_where before grep_files for symbol lookup — it's faster and returns file:line.",
    ],
    parameters: Type.Object({
      name: Type.String({ description: "Symbol name to locate" }),
    }),
    execute: async (_id, params, signal) => {
      const r = spawnSync("codegraph", ["where", params.name], {
        cwd: process.cwd(),
        encoding: "utf-8",
        timeout: 10000,
        signal,
      });
      if (r.error) return text(`Error running codegraph: ${r.error.message}`);
      const out = (r.stdout ?? "").trim();
      if (r.status !== 0 && !out) return text(`codegraph where error:\n${(r.stderr ?? "").trim()}`);
      return text(out || "Symbol not found.");
    },
  });

  // ── codegraph: diff_impact ────────────────────────────────────────────────
  pi.registerTool({
    name: "codegraph_diff_impact",
    label: "Codegraph Diff Impact",
    description: "Impact of current git changes. Shows which functions are affected by staged or unstaged edits.",
    promptSnippet: "codegraph_diff_impact(staged?)",
    promptGuidelines: [
      "Call codegraph_diff_impact before committing to check the blast radius of your changes.",
      "staged=true checks only staged changes.",
    ],
    parameters: Type.Object({
      staged: Type.Optional(Type.Boolean({ description: "Check staged changes only (default: all changes)" })),
    }),
    execute: async (_id, params, signal) => {
      const args = ["diff-impact"];
      if (params.staged) args.push("--staged");
      const r = spawnSync("codegraph", args, {
        cwd: process.cwd(),
        encoding: "utf-8",
        timeout: 15000,
        signal,
      });
      if (r.error) return text(`Error running codegraph: ${r.error.message}`);
      const out = (r.stdout ?? "").trim();
      if (r.status !== 0 && !out) return text(`codegraph diff-impact error:\n${(r.stderr ?? "").trim()}`);
      return text(out || "No impact detected.");
    },
  });
}
