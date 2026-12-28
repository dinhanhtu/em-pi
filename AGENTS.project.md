# Project Rules

Project-specific rules, architecture notes, and conventions for this repo.

**You own this file — em never overwrites it, not even with `em init --force`.**
`AGENTS.md` beside it is em-managed and is rewritten on every `em init`, so
anything you want to survive an upgrade belongs here.

Rules here take precedence over `AGENTS.md` when the two disagree.

## Stack

<!-- languages, frameworks, build/test/lint commands agents should run -->

## Repo layout

<!-- what lives where; which dirs are generated and must not be hand-edited -->

## Conventions

<!-- naming, module layout, patterns to follow or avoid in this codebase -->

## Gotchas

<!-- non-obvious constraints a new agent would otherwise get wrong -->

### Forwarding "tell <pane> ..." to another agent pane

When the user's message opens "tell|ask|have <another agent's pane or project> (to|that|about) ...", it is a command for that
pane: do not do the work in this one. The em-pi dashboard forwards it (`POST /api/tell`; it needs to be running):

- omp: `extensions/em-tell.ts` intercepts the prompt before the model sees it.
- claude: a `UserPromptSubmit` hook in `~/.claude/settings.json` runs `bun scripts/em-tell.ts --claude-hook`. If it says the message
  is for another pane, ask the user to confirm and run the `--send` command it gives.
- agy (Antigravity) and any agent with no hook: this guide is all there is, and nothing enforces it. Run
  `bun /home/travis/Develop/em-pi/scripts/em-tell.ts --send "<the user's words>"` and report what it printed, instead of doing the work.

The target may be a tmux or rex pane running an agent, or a project folder with no agent yet: omp is then started there and gets the message.

Whether a command goes without a confirmation is the dashboard's "Send commands without asking" switch (off by default).
A name that fits two panes, or this very pane, is not forwarded: carry on here, or ask which one was meant.

## Carried over from AGENTS.md (2026-08-17)

## Multi-agent features (optional)

Multi-agent pipeline features (`/pipeline run`, crew orchestration, dynamic workflows) require three optional packages installed globally:

```bash
pi install npm:pi-subagents -g
pi install npm:pi-crew -g
pi install npm:@quintinshaw/pi-dynamic-workflows -g
```

These are auto-installed on first startup after `pi install em-pi`. If auto-install fails (e.g. network issues), run the commands above manually.

| Package | Provides |
|---------|---------|
| `pi-subagents` | Parallel subagent spawning used by Implementer stage |
| `pi-crew` | Crew orchestration (`pi crew run em-sdd <slug>`) |
| `@quintinshaw/pi-dynamic-workflows` | DAG-based pipeline runner for `pipeline.json` |

Without these, all single-agent SDD skills (sdd-feature, sdd-implement, etc.) work normally.

## em-pi-core: Multi-Agent Pipeline (Option C)

This repo uses `pipeline.json` to define a 9-stage SDD DAG executed by Pi.
Each stage runs in an isolated Pi session; all sessions share the project-hub
MCP as the single context bus (task state, specs, RAG, behaviors).

### Shared context bus

All pipeline agents connect to the same project-hub MCP server:
- Task state via `list_tasks` / `update_task`
- Spec artifacts via `search_project`
- Behavior store via `query_behaviors`
- Shared cross-agent memory via ai-hub `memory_add` / `memory_search`

The MCP config `.mcp.json` is auto-passed to every subagent via `--mcp-config`.

### Agent roles and constraints

**Planner** (stages: intake → clarify → specify → plan → sa-review → tasks)
- Tools: search_project, query_behaviors, list_tasks
- Must NOT modify source files — only write to specs/<slug>/
- Gate: `sdd-validate <slug> tasks` must pass before handoff

**Implementer** (stage: implement)
- Runs in git worktree `.worktrees/<slug>` (isolation: worktree)
- After each task: run ws-lint, ws-security-check, then ws-commit
- Gate: all tasks done before handoff to Reviewer

**Reviewer** (stage: review)
- Read-only access to worktree — does NOT commit
- Output: specs/<slug>/review.md with pass/fail per acceptance criterion
- Gate: review.md is checked manually; no `sdd-validate` phase exists for review artifacts

**Auditor** (stage: behavior-audit)
- Runs in a fresh isolated session (isolation: fresh)
- Output: specs/<slug>/behaviors.md updated with coverage gaps

### Running the pipeline

```bash
# Full pipeline for a feature
/pipeline run <slug>

# Resume from a specific stage after failure
/pipeline run <slug> --from implement

# Run one stage only
/pipeline run <slug> --only review

# List all stages and dependencies
/pipeline list
```

### Shared memory conventions

All agents write to ai-hub shared memory with these conventions:
- `source`: "pi-planner" | "pi-implementer" | "pi-reviewer" | "pi-auditor"
- `type`: decision | gotcha | bug-fix | architecture | preference
- `project`: repo basename (e.g. basename of `git rev-parse --show-toplevel`)

### Cross-agent rules

1. Before modifying any symbol, run gitnexus impact analysis.
2. Never rename symbols with find-and-replace — use mcp:rename.
3. Never bypass spec gates — if sdd-validate fails, stop and report.
4. All inter-agent state flows through project-hub MCP, never through
   ad-hoc files outside specs/ or the active worktree.

### Reporting to Gemini

When you finish a task, find something the person should know, or need a decision, leave one short note for Gemini:

    em report "what you finished, found or need decided"

Before you report a finished task, run the checks that cover your change yourself: the narrowest tests that exercise it (not the whole suite), against a throwaway server or temp state, never the real user state. Put the result in the note: the command, how many passed and failed, the names of failures, and what you did not run. If a check fails, say it failed; do not report the task as done.

    em report "done: <task>. bun test mobile/tests/foo.test.ts: 12 pass, 0 fail. Not run: Android build."

`em gemini "..."` does the same. Keep it to a few lines (4000 characters at most) and put no secrets in it. Gemini reads the notes when the person asks; nothing is pushed to it, so do not wait for a reply. `em report` with no text is still the project health report.
