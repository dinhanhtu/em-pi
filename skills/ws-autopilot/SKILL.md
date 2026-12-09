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

Print a summary table (columns: Feature | State | Tasks) — see §1 in `references/report-format.md` for the exact format.

## Session isolation guarantee

`em orchestrate` spawns each feature as a standalone headless `claude -p` subprocess. Every feature
starts with a blank context — equivalent to opening a new terminal and typing the command fresh.
No `/clear` is needed.

**AI-runner policy (account safety).** See §2 in `references/ai-runner-policy.md` for the full rules (env var, allowed runners, refused runners). Do not work around a refusal: tell the user.

## Subagent delegation

Not every task needs a full `em orchestrate` session. Use `em subagent` for bounded, text-in/text-out work. See §3 in `references/subagent-routing.md` for the routing table (feature impl / native subagent / lint patch). Needs `EM_ALLOW_AI_RUNNERS=1`, refuses `--runner agy|opencode|codex`; response is raw text — you apply it.

## Rules

- Never call `sdd-implement` directly inline — always delegate to `em orchestrate`
  so isolation is guaranteed.
- Do not block the calling session waiting for orchestration unless the user asked for it.
- If a feature is already `in-progress` or locked, `em orchestrate` will skip it
  (409 guard) — note this in the report but don't treat it as an error.
- Always print the run ID so the user can query status later with
  `em orchestrate --status`.
