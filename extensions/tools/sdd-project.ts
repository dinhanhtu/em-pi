import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { spawnSync } from "child_process";
import { Type } from "typebox";
import { emPost, findEmPort, text } from "./utils.ts";

export function registerSddProjectTools(pi: ExtensionAPI) {
  // ── em: search_project ────────────────────────────────────────────────────
  pi.registerTool({
    name: "search_project",
    label: "Search Project",
    description:
      "Semantic search across all project docs, specs, requirements, and artifacts via the em RAG vector database. Requires em server running.",
    promptSnippet: "search_project(query, limit?)",
    promptGuidelines: [
      "Use search_project to find existing context before generating new content.",
      "Use search_project to find related specs, prior decisions, and architecture notes.",
      "Returns ranked file paths with snippets. Read the full file for details.",
    ],
    parameters: Type.Object({
      query: Type.String({ description: "Natural language search query" }),
      limit: Type.Optional(Type.Number({ description: "Max results (default 5)" })),
    }),
    execute: async (_id, params, _signal) => {
      const cwd = process.cwd();
      const port = findEmPort(cwd);
      if (!port) return text("em server not running — start with: em start");
      // POST to /api/rag/index is the trigger; search is done via the MCP search_project tool
      // which talks to the same store. We call it via the em HTTP search endpoint.
      const res = emPost(cwd, "/rag/search", { query: params.query, limit: params.limit ?? 5 });
      if (res.status === 404) {
        // Fallback: em index CLI + grep for basic relevance when server search is unavailable
        return text(`/rag/search not available on this em version. Use: em index --changed && grep_files("${params.query}")`);
      }
      if (!res.ok) return text(`search_project failed (${res.status}): ${res.body}`);
      return text(res.body);
    },
  });

  // ── em: index_project ─────────────────────────────────────────────────────
  pi.registerTool({
    name: "index_project",
    label: "Index Project",
    description:
      "Index project files into the em RAG vector database so search_project returns fresh results. Safe to re-run.",
    promptSnippet: "index_project(changed?)",
    promptGuidelines: [
      "Call index_project() for a full re-index after adding specs or docs.",
      "Call index_project(changed: true) for a fast incremental update (git-diff based).",
    ],
    parameters: Type.Object({
      changed: Type.Optional(Type.Boolean({ description: "Only index changed files (faster, default false)" })),
    }),
    execute: async (_id, params, signal) => {
      const cwd = process.cwd();
      const args = ["index", "--root", cwd];
      if (params.changed) args.push("--changed");
      const r = spawnSync("em", args, { encoding: "utf-8", timeout: 120000, signal });
      if (r.error) return text(`Error running em index: ${r.error.message}`);
      const out = [(r.stdout ?? "").trim(), (r.stderr ?? "").trim()].filter(Boolean).join("\n");
      if (r.status !== 0) return text(`em index failed:\n${out}`);
      return text(out || "Index complete.");
    },
  });

  // ── em: mcp_run ───────────────────────────────────────────────────────────
  pi.registerTool({
    name: "mcp_run",
    label: "MCP Run",
    description:
      "Run an em CLI command and return its output. Use for em operations not covered by dedicated tools.",
    promptSnippet: "mcp_run(command)",
    promptGuidelines: [
      "Use mcp_run for em subcommands: validate, reconcile, import-tasks, behaviors, etc.",
      "command is passed to 'em <command>' with --root set to cwd.",
      "Example: mcp_run('validate 045-my-feature spec') runs 'em validate 045-my-feature spec'.",
    ],
    parameters: Type.Object({
      command: Type.String({ description: "em subcommand and args, e.g. 'validate 045-slug spec'" }),
    }),
    execute: async (_id, params, signal) => {
      const cwd = process.cwd();
      const parts = params.command.trim().split(/\s+/);
      const r = spawnSync("em", [...parts, "--root", cwd], {
        encoding: "utf-8",
        timeout: 60000,
        signal,
        cwd,
      });
      if (r.error) return text(`Error running em ${parts[0]}: ${r.error.message}`);
      const out = [(r.stdout ?? "").trim(), (r.stderr ?? "").trim()].filter(Boolean).join("\n");
      if (r.status !== 0) return text(`em ${parts[0]} failed:\n${out}`);
      return text(out || "(no output)");
    },
  });

  // ── em: query_behaviors ───────────────────────────────────────────────────
  pi.registerTool({
    name: "query_behaviors",
    label: "Query Behaviors",
    description: "Query the em behavior ledger for a feature — returns behavior rules for testing and implementation.",
    promptSnippet: "query_behaviors(slug)",
    promptGuidelines: ["Use query_behaviors before implementing to understand expected behavior contracts."],
    parameters: Type.Object({
      slug: Type.String({ description: "Feature slug, e.g. '045-my-feature'" }),
    }),
    execute: async (_id, params, signal) => {
      const cwd = process.cwd();
      const r = spawnSync("em", ["behaviors", "query", params.slug, "--root", cwd], {
        encoding: "utf-8",
        timeout: 10000,
        signal,
        cwd,
      });
      if (r.error) return text(`Error: ${r.error.message}`);
      const out = [(r.stdout ?? "").trim(), (r.stderr ?? "").trim()].filter(Boolean).join("\n");
      return text(out || "No behaviors found.");
    },
  });
}
