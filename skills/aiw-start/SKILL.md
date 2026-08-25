---
name: aiw-start
description: Start the AI Workspace browser dashboard for the current project. NOTE — AI tools (search_project, list_tasks, etc.) work without this via the global MCP plugin. Only needed to open the visual dashboard (Task Board, Project Planner, War Room, Architecture).
tags: [workspace, server, dashboard]
---

Start the AI Workspace **browser dashboard** for this project.

> **Note:** AI tools (`search_project`, `list_tasks`, `update_task`, etc.) are always available
> via the global MCP plugin — you do NOT need the dashboard running for AI work.
> Only run this when you want to open the visual UI in a browser.

## Arguments

$ARGUMENTS

Optional: `--port <number>` to use a specific port. Default: auto-assign.

## Instructions

### Step 1 — Check if already running

```bash
# Look up this project in the registry
cat ~/.em-sdd/data/registry.db 2>/dev/null | sqlite3 /dev/stdin "SELECT port,status FROM projects WHERE path='$(pwd)'" 2>/dev/null
```

If a row with `status=on` exists, health-check it:

```bash
curl -s http://127.0.0.1:<port>/api/projects/health/<port> 2>/dev/null
```

If it responds → report the URL and stop: "Already running at http://localhost:<port>"

### Step 2 — Start the server

Parse `$ARGUMENTS` for `--port <n>`. Build the command:

```bash
# With explicit port
nohup em --root "$(pwd)" start --port <n> > /tmp/ai-w-start.log 2>&1 &
echo $!

# Without port (auto-assign)
nohup em --root "$(pwd)" start > /tmp/ai-w-start.log 2>&1 &
echo $!
```

Run via `mcp_run`. Wait 3 seconds for startup:

```bash
sleep 3
```

### Step 3 — Read the URL from log

```bash
grep "http://localhost:" /tmp/ai-w-start.log | tail -1
```

The server prints the URL on startup (e.g. `http://localhost:34521`).

If not found yet, try once more after another second:

```bash
sleep 1 && grep "http://localhost:" /tmp/ai-w-start.log | tail -1
```

### Step 4 — Verify and report

Health-check the detected port:

```bash
curl -s http://127.0.0.1:<port>/api/info
```

Report to the user:

```
✓ AI Workspace started: http://localhost:<port>
  Project: <projectName from /api/info>
  Open in browser or click the URL above.
```

If startup failed (log shows error or URL not found):

```bash
tail -20 /tmp/ai-w-start.log
```

Report the error from the log.

## Rules

- Use `mcp_run` for all shell commands — never suggest the user run them manually
- Always check if already running before starting (avoids duplicate instance error)
- If em is not found, suggest: `cargo install --path rust-cli` or download from GitHub Releases
- Port 0 = auto-assign (OS picks a free port atomically — no conflicts)
- Log file `/tmp/ai-w-start.log` is overwritten each time (intentional — keeps it clean)
