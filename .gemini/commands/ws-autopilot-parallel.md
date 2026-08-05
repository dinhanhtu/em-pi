---
name: ws-autopilot-parallel
description: Run SDD implement on multiple features simultaneously using pi-subagents — each feature gets its own worktree-isolated subagent with a clean context and per-agent cost tracking.
---

Parallel version of `ws-autopilot`. Uses `pi-subagents` to spawn one isolated subagent per
feature concurrently. Each subagent gets a clean context; the calling session stays interactive.

## Prerequisites

```bash
pi install npm:pi-subagents -g                         # required: task delegation + TUI
pi install npm:@quintinshaw/pi-dynamic-workflows -g    # optional: worktree isolation + cost accounting
```

## Arguments

`$ARGUMENTS` may be:
- empty — run all todo features
- one or more slugs — e.g. `045-rust-playback 046-capsule`
- `--limit N` — cap concurrent subagents (default: 3)
- `--dry-run` — show what would be spawned, then stop

## Instructions

### 1. Detect pi-subagents

```bash
pi list-extensions 2>/dev/null | grep pi-subagents || echo "NOT_INSTALLED"
```

If not installed, fall back gracefully:

> `pi-subagents` is not installed — falling back to sequential `ws-autopilot`.
> To enable parallel mode: `pi install npm:pi-subagents -g`

Then run `/skill:ws-autopilot` with the same `$ARGUMENTS` and stop.

### 2. Determine features

If `$ARGUMENTS` contains explicit slugs, use those. Otherwise:

```bash
em tasks --status todo --json
```

Collect distinct `feature_slug` values. If none remain:

> Nothing to implement — all tasks are done or blocked.

Stop.

If `--dry-run` is set, print the plan and stop:

```
Would spawn N subagents (limit: L):
  - 045-rust-playback
  - 046-capsule
  ...
```

### 3. Parse flags

- `--limit N` → max concurrent subagents (default: 3)
- `--dry-run` → print plan and exit
- Bare words that are not flags are treated as explicit slugs

### 4. Spawn subagents

For each feature slug spawn one subagent via `/subagent`:

```
/subagent \
  --label "<slug>" \
  --worktree \
  --cost-cap 500000 \
  "Implement the feature '<slug>' using the SDD pipeline.

  Run: /skill:sdd-implement <slug>

  This is a fully isolated session. Discover project context from the filesystem.
  Working directory: $(pwd)
  Do not reference anything from the parent session."
```

Flags:
- `--label <slug>` — shown in the pi-subagents TUI panel
- `--worktree` — git-worktree isolation (omit if `@quintinshaw/pi-dynamic-workflows` is not installed)
- `--cost-cap 500000` — abort the subagent if it exceeds 500k tokens

Start up to `--limit` subagents concurrently. As each finishes, start the next queued feature.

### 5. Monitor

While subagents run the pi-subagents TUI panel shows live status. You can also poll:

```bash
em tasks --status done --json
```

Report each feature as it completes. Do not block the user's session.

### 6. Final report

When all subagents finish, print:

```
Parallel run complete  (N agents, limit L)

Feature                      | Status   | Done/Total
-----------------------------|----------|------------
045-rust-playback            | done     | 5/5
046-capsule                  | done     | 3/3
047-some-feature             | failed   | 1/4
```

For any failed agent: show its last error line.

If `@quintinshaw/pi-dynamic-workflows` is installed, print cost summary:

```
Total tokens: ~2.4M  |  Est. cost: $X.XX
```

## Rules

- Subagents are fully isolated — never pass parent session context to them.
- A failed subagent does not abort others; collect all results before reporting.
- If a feature is already `in-progress` (409 guard), skip it and note it in the report.
- Always fall back to sequential `ws-autopilot` when `pi-subagents` is absent.
