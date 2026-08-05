import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { spawnSync } from "child_process";
import { Type } from "typebox";
import { text } from "./utils.ts";

export function registerStructuredTools(pi: ExtensionAPI) {
  // ── nu_run ────────────────────────────────────────────────────────────────
  pi.registerTool({
    name: "nu_run",
    label: "Nushell",
    description:
      "Run a Nushell (nu) command and return its output. Great for structured data manipulation: tables, JSON, CSV, filtering, sorting.",
    promptSnippet: "nu_run(command)",
    promptGuidelines: [
      "Use nu_run for structured data tasks: sorting, filtering tables, parsing JSON/CSV, computing stats.",
      "Prefer `| to json` at the end to get machine-readable output when you need to process results.",
      "nu_run is non-interactive — avoid commands that require a TTY.",
    ],
    parameters: Type.Object({
      command: Type.String({ description: "Nushell command to execute" }),
    }),
    execute: async (_id, params, signal) => {
      const result = spawnSync("nu", ["--no-config-file", "-c", params.command], {
        cwd: process.cwd(),
        encoding: "utf-8",
        maxBuffer: 1024 * 1024,
        signal,
      });

      if (result.error) {
        return text(`Error running nu: ${result.error.message}`);
      }

      const stdout = (result.stdout ?? "").trim();
      const stderr = (result.stderr ?? "").trim();

      if (result.status !== 0) {
        const msg = [stderr || stdout || `nu exited with status ${result.status}`].join("\n");
        return text(`nu error:\n${msg}`);
      }

      if (!stdout && stderr) return text(`(stderr) ${stderr}`);
      if (!stdout) return text("(no output)");

      const lines = stdout.split("\n");
      const truncated = lines.length > 500;
      const body = truncated ? lines.slice(0, 500).join("\n") + `\n… (${lines.length} lines total)` : stdout;
      return text(body);
    },
  });

  // ── ast_grep ──────────────────────────────────────────────────────────────
  pi.registerTool({
    name: "ast_grep",
    label: "AST Grep",
    description:
      "Structural code search using ast-grep (sg). Matches by syntax tree, not text — finds code patterns regardless of whitespace or variable names.",
    promptSnippet: "ast_grep(pattern, lang, path?)",
    promptGuidelines: [
      "Use ast_grep instead of grep_files when you need to match code structure — e.g. all function calls, all if-else chains, all import statements.",
      "pattern uses ast-grep's pattern syntax: $VAR matches any expression, $$$ARGS matches any argument list.",
      "lang must be one of: rust, ts, tsx, js, jsx, py, go, java, c, cpp, cs, html, css.",
    ],
    parameters: Type.Object({
      pattern: Type.String({ description: "ast-grep pattern, e.g. 'console.log($$$)' or 'fn $NAME($$$) { $$$ }'" }),
      lang: Type.String({ description: "Language: rust, ts, js, tsx, jsx, py, go, java, c, cpp, cs, html, css" }),
      path: Type.Optional(Type.String({ description: "Directory or file to search (defaults to '.')" })),
    }),
    execute: async (_id, params, signal) => {
      const args = ["run", "--pattern", params.pattern, "--lang", params.lang];
      if (params.path) args.push(params.path);

      const result = spawnSync("ast-grep", args, {
        cwd: process.cwd(),
        encoding: "utf-8",
        maxBuffer: 1024 * 1024,
        signal,
      });

      if (result.error) return text(`Error running ast-grep: ${result.error.message}`);

      const output = (result.stdout ?? "").trim();
      const stderr = (result.stderr ?? "").trim();

      if (result.status !== 0 && !output) {
        return text(`ast-grep error (status ${result.status})${stderr ? `\n${stderr}` : ""}`);
      }
      if (!output) return text("No matches found.");

      const lines = output.split("\n");
      const truncated = lines.length > 500;
      const body = truncated ? lines.slice(0, 500).join("\n") + `\n… (${lines.length} lines total)` : output;
      return text(body);
    },
  });

  // ── jq ────────────────────────────────────────────────────────────────────
  pi.registerTool({
    name: "jq",
    label: "jq",
    description:
      "Query and transform JSON using jq. Accepts raw JSON input or a file path.",
    promptSnippet: "jq(filter, input?, file?)",
    promptGuidelines: [
      "Use jq for JSON querying, transformation, and extraction — faster and more reliable than manual parsing.",
      "Provide either input (a JSON string) or file (a path to a JSON file), not both.",
      "filter is a jq expression: '.foo', '.[] | select(.active)', '{name, age}', etc.",
    ],
    parameters: Type.Object({
      filter: Type.String({ description: "jq filter expression" }),
      input: Type.Optional(Type.String({ description: "Raw JSON string to filter" })),
      file: Type.Optional(Type.String({ description: "Path to a JSON file" })),
      rawOutput: Type.Optional(Type.Boolean({ description: "Output raw strings instead of JSON-encoded (jq -r)" })),
      compact: Type.Optional(Type.Boolean({ description: "Compact output, no pretty-print (jq -c)" })),
    }),
    execute: async (_id, params, signal) => {
      if (!params.input && !params.file) {
        return text("Provide either `input` (JSON string) or `file` (path).");
      }

      const args: string[] = [];
      if (params.rawOutput) args.push("-r");
      if (params.compact) args.push("-c");
      args.push(params.filter);
      if (params.file) args.push(params.file);

      const result = spawnSync("jq", args, {
        input: params.input ?? undefined,
        cwd: process.cwd(),
        encoding: "utf-8",
        maxBuffer: 1024 * 1024,
        signal,
      });

      if (result.error) return text(`Error running jq: ${result.error.message}`);

      const stdout = (result.stdout ?? "").trim();
      const stderr = (result.stderr ?? "").trim();

      if (result.status !== 0) return text(`jq error:\n${stderr || stdout}`);
      if (!stdout) return text("(no output)");

      const lines = stdout.split("\n");
      const truncated = lines.length > 500;
      return text(truncated ? lines.slice(0, 500).join("\n") + `\n… (${lines.length} lines)` : stdout);
    },
  });
}
