import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { execSync, spawnSync } from "child_process";
import { Type } from "typebox";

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
