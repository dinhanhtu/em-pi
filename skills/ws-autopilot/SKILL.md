---
name: ws-autopilot
description: Run the auto-pilot loop — pick todo features from the backlog and run sdd-implement on each in a fresh isolated session via em orchestrate. Each feature gets its own subprocess with a clean context. Works from claude, agy, or opencode.
tags: [autopilot, orchestration, workspace]
---

Run the autonomous implementation loop: pick todo features from the backlog, then
launch each as a fresh isolated session via `em orchestrate`. Every feature runs
in its own subprocess — context is fully cleared between features automatically.

## Arguments (optional)

`$ARGUMENTS` may be:
- empty — run all todo features
- one or more slugs — run only those features (e.g. `045-rust-playbook-execution 046-rust-knowledge-capsule`)
- `--limit N` — cap concurrent sessions (default: 3)
- `--status` — show current orchestration status without starting

## Instructions

### 1. Check current status first

```bash
em orchestrate --status --json
```

If a run is already active (`"status": "running"`), show the status to the user and
ask whether to stop it or leave it running. Do not start a second run on top.

### 2. Determine which features to run

If `$ARGUMENTS` contains explicit slugs, use them. Otherwise query todo features:

```bash
em tasks --status todo --json
```

This returns a JSON array of tasks. Collect distinct `feature_slug` values.

If no todo tasks remain, report "Nothing to implement — all tasks are done or blocked."
and stop.

### 3. Parse flags from $ARGUMENTS

- Extract `--limit N` if present (pass as `-l N` to orchestrate).
- Any bare words that are not flags are treated as explicit slugs.

### 4. Launch orchestration

```bash
# All todo features — em orchestrate auto-discovers when no slugs given:
em orchestrate [--limit N] [slug1 slug2 ...]
```

Each slug is run in a **fresh subprocess** by `em orchestrate` — the calling
session's context is never shared. There is no need to call `/clear` manually.

Print the run ID returned by the command so the user can track it.

### 5. Monitor (optional, only if user asked to --wait or said "wait for it")

```bash
em orchestrate --status --json
```

Poll every 30 seconds and report progress until all sessions reach done/failed.
Otherwise just launch and return the run ID.

### 6. Report

Show a summary table:

```
Feature                      | State   | Tasks
-----------------------------|---------|------
045-rust-playbook-execution  | running | 3 todo
046-rust-knowledge-capsule   | queued  | 2 todo
```

## Session isolation guarantee

`em orchestrate` spawns each feature as a standalone headless `claude -p` subprocess. Every feature
starts with a blank context — equivalent to opening a new terminal and typing the command fresh.
No `/clear` is needed.

**AI-runner policy (account safety).** Automating a subscription-logged-in CLI can breach the
vendor's terms and get the account locked, so `em` enforces this in code (`rust-core/src/ai_policy.rs`):

- Nothing runs unless `EM_ALLOW_AI_RUNNERS=1` is set in the environment. Without it the run fails at once.
- Only API-key runners run: `claude` with `ANTHROPIC_API_KEY` (or a gateway token / `LITELLM_MASTER_KEY`),
  `api-gateway`/`local`, `api-gemini`. `CLAUDE_CODE_OAUTH_TOKEN` is never forwarded.
- `agy`, `opencode`, `codex`, `pi` and `gemini` are refused outright.

Do not work around a refusal (a wrapper script, a different `AI_CLI_CMD`): tell the user.

## Subagent delegation

Not every task needs a full `em orchestrate` session. Use `em subagent`
for bounded, text-in/text-out work that needs no file access or multi-step reasoning:

| Task type | Use |
|-----------|-----|
| Full feature implementation | `em orchestrate <slug>` (isolated subprocess) |
| Native subagent with tool access | Claude `Agent` tool |
| Lint/format fix, one-liner patch, code snippet | `em subagent --runner local "..."` |

`em subagent` is fastest for cheap text tasks — no session startup overhead, uses
the LLM gateway. It needs `EM_ALLOW_AI_RUNNERS=1` and refuses `--runner agy|opencode|codex`.
The response is raw text; you apply it yourself.

## Rules

- Never call `sdd-implement` directly inline — always delegate to `em orchestrate`
  so isolation is guaranteed.
- Do not block the calling session waiting for orchestration unless the user asked for it.
- If a feature is already `in-progress` or locked, `em orchestrate` will skip it
  (409 guard) — note this in the report but don't treat it as an error.
- Always print the run ID so the user can query status later with
  `em orchestrate --status`.
