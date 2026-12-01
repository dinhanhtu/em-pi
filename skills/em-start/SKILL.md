---
name: em-start
description: Start the em browser dashboard for the current project. NOTE — AI tools (search_project, list_tasks, etc.) work without this via the global MCP plugin. Only needed to open the visual dashboard (Task Board, Project Planner, War Room, Architecture).
tags: [workspace, server, dashboard]
---

Start the em **browser dashboard** for this project.

> **Note:** AI tools (`search_project`, `list_tasks`, `update_task`, etc.) are always available
> via the global MCP plugin — you do NOT need the dashboard running for AI work.
> Only run this when you want to open the visual UI in a browser.

## Arguments

$ARGUMENTS

Optional: `--port <number>` to use a specific port. Default: auto-assign.

## Instructions

### Default — no `--port`

```bash
em open
```

Looks the project up in the registry, health-checks a registered instance and reuses it, otherwise
starts one (waiting up to 30 s for it to answer) and opens the URL in the browser. It prints
`Opening: http://localhost:<port>`. Report that URL.

### With `--port <n>`

`em open` picks the port itself, so start the server directly:

```bash
nohup em --root "$(pwd)" start --port <n> > /tmp/ai-w-start.log 2>&1 &
sleep 3; grep "http://localhost:" /tmp/ai-w-start.log | tail -1     # retry once after 1 s if empty
curl -s http://127.0.0.1:<n>/api/info                               # projectName
```

If the URL never appears, `tail -20 /tmp/ai-w-start.log` and report the error (a port already in use
means an instance is running: report its URL instead).

Report:

```
✓ em started: http://localhost:<port>
  Project: <projectName from /api/info>
```

## Rules

- Use `mcp_run` for all shell commands — never suggest the user run them manually
- If em is not found, suggest: `cargo install --path rust-cli` or download from GitHub Releases
- Log file `/tmp/ai-w-start.log` is overwritten each time (intentional — keeps it clean)
