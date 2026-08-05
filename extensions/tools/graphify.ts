import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { spawnSync } from "child_process";
import { Type } from "typebox";
import { text } from "./utils.ts";

export function registerGraphifyTools(pi: ExtensionAPI) {
  // ── graphify: query ───────────────────────────────────────────────────────
  pi.registerTool({
    name: "graphify_query",
    label: "Graphify Query",
    description:
      "Search the graphify knowledge graph for nodes related to a concept. Returns a scoped subgraph of related files and symbols.",
    promptSnippet: "graphify_query(question)",
    promptGuidelines: [
      "Use graphify_query before reading source files to orient yourself in the codebase.",
      "Returns nodes and edges relevant to the query — use them to know which files to read.",
      "Prefer graphify_query over grep_files for 'how does X work' questions.",
    ],
    parameters: Type.Object({
      question: Type.String({ description: "Natural language question or concept to explore" }),
    }),
    execute: async (_id, params, signal) => {
      const r = spawnSync("graphify", ["query", params.question], {
        cwd: process.cwd(),
        encoding: "utf-8",
        timeout: 15000,
        signal,
      });
      if (r.error) return text(`Error running graphify: ${r.error.message}`);
      const out = (r.stdout ?? "").trim();
      const err = (r.stderr ?? "").trim();
      if (r.status !== 0 && !out) return text(`graphify query error:\n${err || "unknown error"}`);
      return text(out || "No results.");
    },
  });

  // ── graphify: explain ─────────────────────────────────────────────────────
  pi.registerTool({
    name: "graphify_explain",
    label: "Graphify Explain",
    description: "Get a plain-language explanation of a code concept, file, or symbol and its neighbors in the knowledge graph.",
    promptSnippet: "graphify_explain(concept)",
    promptGuidelines: [
      "Use graphify_explain for focused concept explanations — narrower than graphify_query.",
      "Good for: 'what is X', 'explain the auth flow', 'what does file Y do'.",
    ],
    parameters: Type.Object({
      concept: Type.String({ description: "Concept, file path, or symbol name to explain" }),
    }),
    execute: async (_id, params, signal) => {
      const r = spawnSync("graphify", ["explain", params.concept], {
        cwd: process.cwd(),
        encoding: "utf-8",
        timeout: 15000,
        signal,
      });
      if (r.error) return text(`Error running graphify: ${r.error.message}`);
      const out = (r.stdout ?? "").trim();
      if (r.status !== 0 && !out) return text(`graphify explain error:\n${(r.stderr ?? "").trim()}`);
      return text(out || "No explanation available.");
    },
  });

  // ── graphify: path ────────────────────────────────────────────────────────
  pi.registerTool({
    name: "graphify_path",
    label: "Graphify Path",
    description: "Find the shortest relationship path between two nodes in the graphify knowledge graph.",
    promptSnippet: "graphify_path(from, to)",
    promptGuidelines: [
      "Use graphify_path to understand how two files or concepts are related.",
      "Good for: 'how does A connect to B', 'what links X to Y'.",
    ],
    parameters: Type.Object({
      from: Type.String({ description: "Start node (file path, symbol, or concept)" }),
      to: Type.String({ description: "End node (file path, symbol, or concept)" }),
    }),
    execute: async (_id, params, signal) => {
      const r = spawnSync("graphify", ["path", params.from, params.to], {
        cwd: process.cwd(),
        encoding: "utf-8",
        timeout: 15000,
        signal,
      });
      if (r.error) return text(`Error running graphify: ${r.error.message}`);
      const out = (r.stdout ?? "").trim();
      if (r.status !== 0 && !out) return text(`graphify path error:\n${(r.stderr ?? "").trim()}`);
      return text(out || "No path found.");
    },
  });
}
