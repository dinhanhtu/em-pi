import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { spawnSync } from "child_process";
import { Type } from "typebox";
import { text } from "./utils.ts";

export function registerGitnexusTools(pi: ExtensionAPI) {
  // ── gitnexus: query ───────────────────────────────────────────────────────
  pi.registerTool({
    name: "gitnexus_query",
    label: "GitNexus Query",
    description:
      "Search the GitNexus knowledge graph for execution flows related to a concept. Returns ranked process flows and symbol context.",
    promptSnippet: "gitnexus_query(search_query)",
    promptGuidelines: [
      "Use gitnexus_query to find which execution flows involve a concept or module.",
      "More process-oriented than graphify_query — returns call flows, not just file relationships.",
    ],
    parameters: Type.Object({
      search_query: Type.String({ description: "Concept or keyword to search for in the knowledge graph" }),
    }),
    execute: async (_id, params, signal) => {
      const r = spawnSync("gitnexus", ["query", params.search_query], {
        cwd: process.cwd(),
        encoding: "utf-8",
        timeout: 15000,
        signal,
      });
      if (r.error) return text(`Error running gitnexus: ${r.error.message}`);
      const out = (r.stdout ?? "").trim();
      if (r.status !== 0 && !out) return text(`gitnexus query error:\n${(r.stderr ?? "").trim()}`);
      return text(out || "No results.");
    },
  });

  // ── gitnexus: impact ──────────────────────────────────────────────────────
  pi.registerTool({
    name: "gitnexus_impact",
    label: "GitNexus Impact",
    description:
      "Blast radius analysis: what breaks if you change a symbol? Returns direct callers, affected processes, and risk level.",
    promptSnippet: "gitnexus_impact(target, direction?)",
    promptGuidelines: [
      "ALWAYS call gitnexus_impact before editing any function, class, or method.",
      "direction='upstream' (default) finds callers; 'downstream' finds what this symbol calls.",
      "Warn the user if risk level is HIGH or CRITICAL before proceeding.",
    ],
    parameters: Type.Object({
      target: Type.String({ description: "Symbol name to analyze (function, class, or method)" }),
      direction: Type.Optional(Type.String({ description: "'upstream' (callers, default) or 'downstream' (callees)" })),
    }),
    execute: async (_id, params, signal) => {
      const args = ["impact", params.target];
      if (params.direction) args.push("--direction", params.direction);
      const r = spawnSync("gitnexus", args, {
        cwd: process.cwd(),
        encoding: "utf-8",
        timeout: 15000,
        signal,
      });
      if (r.error) return text(`Error running gitnexus: ${r.error.message}`);
      const out = (r.stdout ?? "").trim();
      if (r.status !== 0 && !out) return text(`gitnexus impact error:\n${(r.stderr ?? "").trim()}`);
      return text(out || "No impact data.");
    },
  });

  // ── gitnexus: context ─────────────────────────────────────────────────────
  pi.registerTool({
    name: "gitnexus_context",
    label: "GitNexus Context",
    description:
      "360-degree view of a code symbol: callers, callees, execution flows it participates in, and source location.",
    promptSnippet: "gitnexus_context(name)",
    promptGuidelines: [
      "Use gitnexus_context for full symbol understanding before editing.",
      "More thorough than gitnexus_impact — includes callees and process membership.",
    ],
    parameters: Type.Object({
      name: Type.String({ description: "Symbol name (function, class, or method)" }),
    }),
    execute: async (_id, params, signal) => {
      const r = spawnSync("gitnexus", ["context", params.name], {
        cwd: process.cwd(),
        encoding: "utf-8",
        timeout: 15000,
        signal,
      });
      if (r.error) return text(`Error running gitnexus: ${r.error.message}`);
      const out = (r.stdout ?? "").trim();
      if (r.status !== 0 && !out) return text(`gitnexus context error:\n${(r.stderr ?? "").trim()}`);
      return text(out || "No context found.");
    },
  });

  // ── gitnexus: detect_changes ──────────────────────────────────────────────
  pi.registerTool({
    name: "gitnexus_detect_changes",
    label: "GitNexus Detect Changes",
    description:
      "Map current git diff hunks to indexed symbols and affected execution flows. Use before committing to verify blast radius.",
    promptSnippet: "gitnexus_detect_changes(scope?, base_ref?)",
    promptGuidelines: [
      "Call gitnexus_detect_changes before committing to check what symbols you changed.",
      "scope='compare' with base_ref='main' compares against the main branch.",
    ],
    parameters: Type.Object({
      scope: Type.Optional(Type.String({ description: "'diff' (default, working tree) or 'compare' (vs base_ref)" })),
      base_ref: Type.Optional(Type.String({ description: "Base ref to compare against, e.g. 'main'" })),
    }),
    execute: async (_id, params, signal) => {
      const args = ["detect-changes"];
      if (params.scope) args.push("--scope", params.scope);
      if (params.base_ref) args.push("--base-ref", params.base_ref);
      const r = spawnSync("gitnexus", args, {
        cwd: process.cwd(),
        encoding: "utf-8",
        timeout: 20000,
        signal,
      });
      if (r.error) return text(`Error running gitnexus: ${r.error.message}`);
      const out = (r.stdout ?? "").trim();
      if (r.status !== 0 && !out) return text(`gitnexus detect-changes error:\n${(r.stderr ?? "").trim()}`);
      return text(out || "No changes detected.");
    },
  });
}
