import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { execSync, spawnSync } from "child_process";
import { existsSync, readFileSync } from "fs";
import { join } from "path";
import { Type } from "typebox";

// ── em server port discovery ──────────────────────────────────────────────────
// Reads the SQLite registry at ~/.ai-workspace/data/registry.db via em CLI.
// Falls back to scanning .ai-workspace/em-server.log for the last bound port.
function findEmPort(cwd: string): number | null {
  // Fast path: ask em directly
  const r = spawnSync("em", ["tasks", "--json", "--root", cwd], {
    encoding: "utf-8",
    timeout: 3000,
  });
  // If it works, server is up — extract port from .ai-workspace/.port if present
  const portFile = join(cwd, ".ai-workspace", ".port");
  if (existsSync(portFile)) {
    const p = parseInt(readFileSync(portFile, "utf-8").trim(), 10);
    if (!isNaN(p)) return p;
  }
  // Try log file
  const log = join(cwd, ".ai-workspace", "em-server.log");
  if (existsSync(log)) {
    const tail = readFileSync(log, "utf-8").split("\n").slice(-50).join("\n");
    const m = tail.match(/listening on.*:(\d{4,5})/i) ?? tail.match(/:(\d{4,5})/);
    if (m) return parseInt(m[1], 10);
  }
  return null;
}

function emGet(cwd: string, path: string): { ok: boolean; body: string; status: number } {
  const port = findEmPort(cwd);
  if (!port) return { ok: false, body: "em server not running — start with: em start", status: 0 };
  const r = spawnSync("curl", ["-s", "-w", "\n__STATUS__%{http_code}", `http://127.0.0.1:${port}/api${path}`], {
    encoding: "utf-8",
    timeout: 10000,
  });
  const raw = r.stdout ?? "";
  const m = raw.match(/\n__STATUS__(\d+)$/);
  const status = m ? parseInt(m[1], 10) : 0;
  const body = m ? raw.slice(0, raw.lastIndexOf("\n__STATUS__")).trim() : raw.trim();
  return { ok: status >= 200 && status < 300, body, status };
}

function emPost(cwd: string, path: string, payload: object): { ok: boolean; body: string; status: number } {
  const port = findEmPort(cwd);
  if (!port) return { ok: false, body: "em server not running — start with: em start", status: 0 };
  const r = spawnSync(
    "curl",
    ["-s", "-w", "\n__STATUS__%{http_code}", "-X", "POST",
     "-H", "Content-Type: application/json",
     "-d", JSON.stringify(payload),
     `http://127.0.0.1:${port}/api${path}`],
    { encoding: "utf-8", timeout: 30000 },
  );
  const raw = r.stdout ?? "";
  const m = raw.match(/\n__STATUS__(\d+)$/);
  const status = m ? parseInt(m[1], 10) : 0;
  const body = m ? raw.slice(0, raw.lastIndexOf("\n__STATUS__")).trim() : raw.trim();
  return { ok: status >= 200 && status < 300, body, status };
}

function emPatch(cwd: string, path: string, payload: object): { ok: boolean; body: string; status: number } {
  const port = findEmPort(cwd);
  if (!port) return { ok: false, body: "em server not running — start with: em start", status: 0 };
  const r = spawnSync(
    "curl",
    ["-s", "-w", "\n__STATUS__%{http_code}", "-X", "PATCH",
     "-H", "Content-Type: application/json",
     "-d", JSON.stringify(payload),
     `http://127.0.0.1:${port}/api${path}`],
    { encoding: "utf-8", timeout: 10000 },
  );
  const raw = r.stdout ?? "";
  const m = raw.match(/\n__STATUS__(\d+)$/);
  const status = m ? parseInt(m[1], 10) : 0;
  const body = m ? raw.slice(0, raw.lastIndexOf("\n__STATUS__")).trim() : raw.trim();
  return { ok: status >= 200 && status < 300, body, status };
}

function text(t: string) {
  return { content: [{ type: "text" as const, text: t }], details: undefined };
}

export default function (pi: ExtensionAPI) {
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

  // ── web_fetch ─────────────────────────────────────────────────────────────
  pi.registerTool({
    name: "web_fetch",
    label: "Web Fetch",
    description:
      "Fetch a URL and return its content. Good for docs pages, raw GitHub files, plain-text APIs.",
    promptSnippet: "web_fetch(url, maxBytes?)",
    promptGuidelines: [
      "Use web_fetch to read documentation, raw GitHub files, or any plain-text URL.",
      "HTML responses are returned as-is; pipe through jq if the response is JSON.",
      "maxBytes defaults to 50000 — increase for large files, decrease to save context.",
    ],
    parameters: Type.Object({
      url: Type.String({ description: "URL to fetch" }),
      maxBytes: Type.Optional(Type.Number({ description: "Max response bytes to return (default 50000)" })),
    }),
    execute: async (_id, params, signal) => {
      const limit = params.maxBytes ?? 50_000;
      const result = spawnSync(
        "curl",
        ["-sL", "--max-filesize", String(limit), "-A", "pi-agent/1.0", params.url],
        { encoding: "utf-8", maxBuffer: limit + 4096, signal }
      );

      if (result.error) return text(`Error running curl: ${result.error.message}`);
      if (result.status !== 0) {
        return text(`curl exited with status ${result.status}\n${(result.stderr ?? "").trim()}`);
      }

      const body = (result.stdout ?? "").trim();
      if (!body) return text("(empty response)");

      if (body.length > limit) {
        return text(body.slice(0, limit) + `\n… (truncated at ${limit} bytes)`);
      }
      return text(body);
    },
  });

  // ── http_request ──────────────────────────────────────────────────────────
  pi.registerTool({
    name: "http_request",
    label: "HTTP Request",
    description:
      "Make a structured HTTP request (GET/POST/PUT/PATCH/DELETE) with headers and body. Returns status code + response body.",
    promptSnippet: "http_request(method, url, headers?, body?, contentType?)",
    promptGuidelines: [
      "Use http_request for API calls where you need to set method, headers, or a request body.",
      "For simple GET requests to fetch docs, prefer web_fetch — it's simpler.",
      "contentType defaults to 'application/json' when body is provided.",
    ],
    parameters: Type.Object({
      method: Type.String({ description: "HTTP method: GET, POST, PUT, PATCH, DELETE" }),
      url: Type.String({ description: "Request URL" }),
      headers: Type.Optional(
        Type.Record(Type.String(), Type.String(), { description: "Request headers as key/value object" })
      ),
      body: Type.Optional(Type.String({ description: "Request body (string or JSON string)" })),
      contentType: Type.Optional(Type.String({ description: "Content-Type header (default: application/json)" })),
    }),
    execute: async (_id, params, signal) => {
      const args = ["-sL", "-w", "\n__STATUS__%{http_code}", "-X", params.method.toUpperCase()];

      if (params.headers) {
        for (const [k, v] of Object.entries(params.headers)) {
          args.push("-H", `${k}: ${v}`);
        }
      }
      if (params.body) {
        const ct = params.contentType ?? "application/json";
        args.push("-H", `Content-Type: ${ct}`, "-d", params.body);
      }

      args.push(params.url);

      const result = spawnSync("curl", args, {
        encoding: "utf-8",
        maxBuffer: 1024 * 1024,
        signal,
      });

      if (result.error) return text(`Error running curl: ${result.error.message}`);

      const raw = result.stdout ?? "";
      const statusMatch = raw.match(/\n__STATUS__(\d+)$/);
      const status = statusMatch ? statusMatch[1] : "?";
      const body = statusMatch ? raw.slice(0, raw.lastIndexOf("\n__STATUS__")).trim() : raw.trim();

      const preview = body.length > 10_000 ? body.slice(0, 10_000) + "\n… (truncated)" : body;
      return text(`HTTP ${status}\n\n${preview || "(empty body)"}`);
    },
  });

  // ── tmux_run ──────────────────────────────────────────────────────────────
  pi.registerTool({
    name: "tmux_run",
    label: "Tmux Run",
    description:
      "Spawn a shell command in a background tmux pane and return the pane ID. Use tmux_capture to read its output later.",
    promptSnippet: "tmux_run(command, name?)",
    promptGuidelines: [
      "Use tmux_run to start long-running processes (dev servers, watchers, builds) without blocking.",
      "Returns a pane ID like 'em-tools:0.1' — pass it to tmux_capture to read output.",
      "name sets the tmux window name for easy identification.",
    ],
    parameters: Type.Object({
      command: Type.String({ description: "Shell command to run in the background pane" }),
      name: Type.Optional(Type.String({ description: "Window name (default: 'pi-bg')" })),
    }),
    execute: async (_id, params, signal) => {
      const windowName = params.name ?? "pi-bg";
      const sessionName = `pi-tools-${Date.now()}`;

      // Create a new detached tmux session with the command
      const result = spawnSync(
        "tmux",
        ["new-session", "-d", "-s", sessionName, "-n", windowName, params.command],
        { encoding: "utf-8", signal }
      );

      if (result.error) return text(`Error running tmux: ${result.error.message}`);
      if (result.status !== 0) {
        return text(`tmux error (status ${result.status})\n${(result.stderr ?? "").trim()}`);
      }

      const paneId = `${sessionName}:${windowName}.0`;
      return text(`Started in tmux pane: ${paneId}\nUse tmux_capture(paneId: "${paneId}") to read output.`);
    },
  });

  // ── tmux_capture ──────────────────────────────────────────────────────────
  pi.registerTool({
    name: "tmux_capture",
    label: "Tmux Capture",
    description:
      "Capture current output from a tmux pane. Use after tmux_run to read command output.",
    promptSnippet: "tmux_capture(paneId)",
    promptGuidelines: [
      "Pass the paneId returned by tmux_run.",
      "Call repeatedly to poll for completion — look for shell prompt or process exit marker.",
      "Output is the last N lines of the pane's scrollback buffer.",
    ],
    parameters: Type.Object({
      paneId: Type.String({ description: "Tmux pane ID returned by tmux_run, e.g. 'pi-tools-123:pi-bg.0'" }),
      lines: Type.Optional(Type.Number({ description: "Number of lines to capture from the end (default 100)" })),
    }),
    execute: async (_id, params, signal) => {
      const lineCount = params.lines ?? 100;
      const result = spawnSync(
        "tmux",
        ["capture-pane", "-p", "-t", params.paneId, "-S", String(-lineCount)],
        { encoding: "utf-8", signal }
      );

      if (result.error) return text(`Error running tmux: ${result.error.message}`);
      if (result.status !== 0) {
        return text(`tmux error: pane '${params.paneId}' not found or session ended.\n${(result.stderr ?? "").trim()}`);
      }

      const output = (result.stdout ?? "").trim();
      return text(output || "(pane is empty)");
    },
  });

  // ── em: list_tasks ───────────────────────────────────────────────────────────
  pi.registerTool({
    name: "list_tasks",
    label: "List Tasks",
    description:
      "List SDD tasks from the em task board (lifecycle.db). Returns todo tasks by default. Use slug to filter to a feature.",
    promptSnippet: "list_tasks(slug?, status?)",
    promptGuidelines: [
      "Use list_tasks to get todo tasks before implementing a feature.",
      "Pass status='all' to see every task regardless of state.",
      "Returns JSON array with task_id, description, status, phase, story, and token estimates.",
    ],
    parameters: Type.Object({
      slug: Type.Optional(Type.String({ description: "Feature slug to filter by (e.g. '045-my-feature')" })),
      status: Type.Optional(Type.String({ description: "Status filter: todo (default), done, in-progress, failed, blocked, all" })),
    }),
    execute: async (_id, params, signal) => {
      const cwd = process.cwd();
      const args = ["tasks", "--root", cwd, "--json"];
      if (params.slug) args.push("--feature", params.slug);
      if (params.status) args.push("--status", params.status);
      const r = spawnSync("em", args, { encoding: "utf-8", timeout: 10000, signal });
      if (r.error) return text(`Error running em tasks: ${r.error.message}`);
      if (r.status !== 0) return text(`em tasks error:\n${(r.stderr ?? "").trim() || r.stdout}`);
      const out = (r.stdout ?? "").trim();
      return text(out || "[]");
    },
  });

  // ── em: get_task ──────────────────────────────────────────────────────────
  pi.registerTool({
    name: "get_task",
    label: "Get Task",
    description: "Get a single SDD task by its full task_id (e.g. '045-my-feature-TASK001').",
    promptSnippet: "get_task(task_id)",
    promptGuidelines: ["Use get_task to inspect a specific task before updating it."],
    parameters: Type.Object({
      task_id: Type.String({ description: "Full task ID, e.g. '045-my-feature-TASK001'" }),
    }),
    execute: async (_id, params, signal) => {
      const cwd = process.cwd();
      const res = emGet(cwd, `/sdd-tasks/${encodeURIComponent(params.task_id)}`);
      if (!res.ok) return text(`get_task failed (${res.status}): ${res.body}`);
      return text(res.body);
    },
  });

  // ── em: update_task ───────────────────────────────────────────────────────
  pi.registerTool({
    name: "update_task",
    label: "Update Task",
    description:
      "Update a task's status, time, tokens, or notes in the em task board. Use to mark tasks in-progress or done.",
    promptSnippet: "update_task(task_id, status?, notes?, total_tokens?, time_spent_mins?)",
    promptGuidelines: [
      "Call update_task with status='in-progress' when starting a task.",
      "Call update_task with status='done' when a task is complete.",
      "Pass total_tokens and time_spent_mins when marking done for accurate tracking.",
      "implementer_type must be 'claude', 'agy', or 'human'.",
    ],
    parameters: Type.Object({
      task_id: Type.String({ description: "Full task ID, e.g. '045-my-feature-TASK001'" }),
      status: Type.Optional(Type.String({ description: "New status: todo, in-progress, done, failed, blocked" })),
      notes: Type.Optional(Type.String({ description: "Progress notes or failure context" })),
      total_tokens: Type.Optional(Type.Number({ description: "Total tokens used for this task" })),
      time_spent_mins: Type.Optional(Type.Number({ description: "Time spent in minutes" })),
      implementer_type: Type.Optional(Type.String({ description: "Who implemented: claude, agy, or human" })),
      implementer_model: Type.Optional(Type.String({ description: "Model used, e.g. 'claude-sonnet-4-6'" })),
    }),
    execute: async (_id, params, _signal) => {
      const cwd = process.cwd();
      const body: Record<string, unknown> = {};
      if (params.status !== undefined) body.status = params.status;
      if (params.notes !== undefined) body.notes = params.notes;
      if (params.total_tokens !== undefined) body.total_tokens = params.total_tokens;
      if (params.time_spent_mins !== undefined) body.time_spent_mins = params.time_spent_mins;
      if (params.implementer_type !== undefined) body.implementer_type = params.implementer_type;
      if (params.implementer_model !== undefined) body.implementer_model = params.implementer_model;
      const res = emPatch(cwd, `/sdd-tasks/${encodeURIComponent(params.task_id)}`, body);
      if (!res.ok) return text(`update_task failed (${res.status}): ${res.body}`);
      return text(`Task ${params.task_id} updated.`);
    },
  });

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

  // ── em: list_features ─────────────────────────────────────────────────────
  pi.registerTool({
    name: "list_features",
    label: "List Features",
    description: "List all features from the em project backlog (features.json).",
    promptSnippet: "list_features()",
    promptGuidelines: ["Use list_features to see all planned, in-progress, and done features."],
    parameters: Type.Object({}),
    execute: async (_id, _params, _signal) => {
      const cwd = process.cwd();
      const res = emGet(cwd, "/features");
      if (!res.ok) return text(`list_features failed (${res.status}): ${res.body}`);
      return text(res.body);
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

  // ── notify ────────────────────────────────────────────────────────────────
  pi.registerTool({
    name: "notify",
    label: "Notify",
    description:
      "Send a desktop notification via notify-send. Use to alert the user when a long background task finishes.",
    promptSnippet: "notify(title, body?)",
    promptGuidelines: [
      "Use notify after tmux_run completes, or at the end of a long implementation task.",
      "Keep title short (≤60 chars). body is optional detail.",
    ],
    parameters: Type.Object({
      title: Type.String({ description: "Notification title" }),
      body: Type.Optional(Type.String({ description: "Notification body text" })),
      urgency: Type.Optional(Type.String({ description: "Urgency level: low, normal, critical (default: normal)" })),
    }),
    execute: async (_id, params, signal) => {
      const args = ["--urgency", params.urgency ?? "normal", params.title];
      if (params.body) args.push(params.body);

      const result = spawnSync("notify-send", args, { encoding: "utf-8", signal });

      if (result.error) return text(`Error running notify-send: ${result.error.message}`);
      if (result.status !== 0) {
        return text(`notify-send error (status ${result.status})\n${(result.stderr ?? "").trim()}`);
      }
      return text(`Notification sent: "${params.title}"`);
    },
  });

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
