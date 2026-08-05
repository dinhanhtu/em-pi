import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { spawnSync } from "child_process";
import { Type } from "typebox";
import { text } from "./utils.ts";

export function registerSearchTools(pi: ExtensionAPI) {
  // ── grep_files ────────────────────────────────────────────────────────────
  pi.registerTool({
    name: "grep_files",
    label: "Grep Files",
    description:
      "Search file contents using ripgrep (rg). Returns matching lines with file, line number, and column.",
    promptSnippet: "grep_files(pattern, path?, glob?, caseSensitive?, fixedStrings?, context?, maxCount?, filesOnly?)",
    promptGuidelines: [
      "Prefer grep_files over bash+rg for structured searches — it returns clean, truncated output.",
      "Use fixedStrings:true for literal searches (no regex escaping needed).",
      "Use filesOnly:true to get just file paths when you only need to know which files match.",
    ],
    parameters: Type.Object({
      pattern: Type.String({ description: "Search pattern (regex by default)" }),
      path: Type.Optional(Type.String({ description: "Directory or file to search (defaults to '.')" })),
      glob: Type.Optional(Type.String({ description: "Glob pattern for files, e.g. '*.rs'" })),
      caseSensitive: Type.Optional(Type.Boolean({ description: "Case-sensitive match (default true)" })),
      fixedStrings: Type.Optional(Type.Boolean({ description: "Treat pattern as literal string, not regex" })),
      context: Type.Optional(Type.Number({ description: "Lines of context around each match" })),
      maxCount: Type.Optional(Type.Number({ description: "Max matches per file" })),
      filesOnly: Type.Optional(Type.Boolean({ description: "Only list file paths that contain matches" })),
    }),
    execute: async (_id, params, signal) => {
      const args = ["--no-heading", "--line-number", "--column"];

      if (params.caseSensitive === false) args.push("--ignore-case");
      if (params.fixedStrings) args.push("--fixed-strings");
      if (params.filesOnly) args.push("--files-with-matches");
      if (params.context != null) args.push("--context", String(params.context));
      if (params.maxCount != null) args.push("--max-count", String(params.maxCount));
      if (params.glob) args.push("--glob", params.glob);

      args.push(params.pattern);
      if (params.path) args.push(params.path);

      const result = spawnSync("rg", args, {
        cwd: process.cwd(),
        encoding: "utf-8",
        maxBuffer: 1024 * 1024,
        signal,
      });

      if (result.error) {
        return text(`Error running rg: ${result.error.message}`);
      }

      const output = (result.stdout ?? "").trim();
      const stderr = (result.stderr ?? "").trim();

      if (result.status === 1 && !output) {
        return text("No matches found.");
      }
      if (result.status !== 0 && result.status !== 1) {
        return text(`rg exited with status ${result.status}${stderr ? `\n${stderr}` : ""}`);
      }

      const lines = output.split("\n");
      const truncated = lines.length > 500;
      const body = truncated ? lines.slice(0, 500).join("\n") + `\n… (truncated, ${lines.length} lines total)` : output;
      return text(body || "No matches found.");
    },
  });

  // ── find_files ────────────────────────────────────────────────────────────
  pi.registerTool({
    name: "find_files",
    label: "Find Files",
    description:
      "Find files by name pattern using fd. Faster and more ergonomic than 'find'.",
    promptSnippet: "find_files(pattern, path?)",
    promptGuidelines: [
      "Use find_files to locate files by name before reading them.",
      "pattern is a regex matched against the file name (not full path) by default.",
    ],
    parameters: Type.Object({
      pattern: Type.String({ description: "Name pattern (regex) to match against file names" }),
      path: Type.Optional(Type.String({ description: "Directory to search (defaults to '.')" })),
    }),
    execute: async (_id, params, signal) => {
      const args = [params.pattern];
      if (params.path) args.push(params.path);

      const result = spawnSync("fd", args, {
        cwd: process.cwd(),
        encoding: "utf-8",
        maxBuffer: 512 * 1024,
        signal,
      });

      if (result.error) {
        return text(`Error running fd: ${result.error.message}`);
      }

      const output = (result.stdout ?? "").trim();
      if (!output) return text("No files found.");

      const lines = output.split("\n");
      const truncated = lines.length > 300;
      const body = truncated ? lines.slice(0, 300).join("\n") + `\n… (${lines.length} total, showing 300)` : output;
      return text(body);
    },
  });

  // ── fzf_filter ────────────────────────────────────────────────────────────
  pi.registerTool({
    name: "fzf_filter",
    label: "Fuzzy Filter",
    description:
      "Fuzzy-filter a list of strings using fzf. Non-interactive — returns ranked matches for the query.",
    promptSnippet: "fzf_filter(query, choices[])",
    promptGuidelines: [
      "Use fzf_filter to narrow a large list of paths, symbols, or names to the most relevant matches.",
      "Returns items ranked by fuzzy match score, best match first.",
    ],
    parameters: Type.Object({
      query: Type.String({ description: "Fuzzy search query" }),
      choices: Type.Array(Type.String(), { description: "List of strings to filter" }),
    }),
    execute: async (_id, params, signal) => {
      const input = params.choices.join("\n");

      const result = spawnSync("fzf", ["--filter", params.query, "--no-sort"], {
        input,
        cwd: process.cwd(),
        encoding: "utf-8",
        maxBuffer: 512 * 1024,
        signal,
      });

      if (result.error) {
        return text(`Error running fzf: ${result.error.message}`);
      }

      const output = (result.stdout ?? "").trim();
      if (!output) return text("No matches.");

      const lines = output.split("\n");
      const truncated = lines.length > 200;
      const body = truncated ? lines.slice(0, 200).join("\n") + `\n… (${lines.length} matches, showing 200)` : output;
      return text(body);
    },
  });
}
