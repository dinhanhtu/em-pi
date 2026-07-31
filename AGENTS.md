<!-- BEGIN AI-WORKSPACE MANAGED -->
# AI Workspace (AIW)

SDD-driven development workspace with dashboard, task tracking, worktree isolation, and multi-agent orchestration.

## Suggest Better Options

When asked to implement a feature, propose a solution, or weigh an idea, don't just build the first thing requested. First look for whether a **better, more effective, simpler, or more standard/idiomatic** approach exists. Briefly present the strongest alternative(s) with their trade-offs, then recommend one — _before_ writing code or committing to a direction. If the requested approach is already the best fit, say so and proceed. Keep this lightweight: a sentence or two of options, not an essay.

## Default Workflow: Idea -> RAG -> Plan -> Implement

Every new idea or feature follows this pipeline — capture it, index it, plan it (gated), implement it (tracked). **Don't jump straight to coding a new idea.**

1. **Capture** — write a short summary of the idea to `docs/input/<slug>.md` (problem, goal, constraints, rough scope). One file per idea.
2. **Index (RAG)** — `index_project({ changed: true })` MCP tool (fallback: `em index --changed`) or `index_project({})` for full re-index, so agents retrieve it as context via `search_project`.
3. **Plan (gated)** — `/sdd-feature <idea>` -> specify -> plan -> tasks, with the artifact gate between phases (blocks empty/stub phases); stops at tasks for review. Output: `specs/<slug>/{spec,plan,tasks}.md`.
4. **Implement & track** — import to the board (`import_tasks({ slug: "<slug>" })` MCP tool), then `/sdd-implement <slug>` (or the War Room for role-based runs). Status/time/tokens are tracked in `lifecycle.db`; run features in parallel via git worktrees (see Parallel Feature Implementation below).

Right-sizing (enforced): `/sdd-feature` runs a Step 0 triage that sizes the change into a lane (see `.ai-workspace/specify/memory/triage-rules.md`) and routes it — **XS** (<=2 lines, <=1 file, no behavior change) skips `specs/` (direct edit + one tracked row, `lane=XS`); **S** (<=~40 lines, <=3 files, single responsibility, no schema/interface change) produces one `change.md` only; **M/L** runs the full specify->plan->tasks chain above. The chosen lane is recorded on the tracked row (`update_task(lane)`) and is human-overridable. Bugfixes may still use `/sdd-fix`.

# AI Coding Rules

These rules apply to all AI-assisted work in this project. They optimize for code quality, predictable AI behavior, and efficient token use.

## Agent Conduct (Claude parity — ALL agents)

Claude Code enforces these natively; Gemini, Codex, Copilot, Junie, opencode, and Cursor must follow them explicitly:

1. **Verify before declaring done.** After any code change: build/typecheck, lint, and run every test covering the change; fix and re-run until clean. Never report success without having run the checks.
2. **Report outcomes faithfully.** If a test fails, say so and show the failing output. If a step was skipped, say it was skipped. Never claim an unverified result, and don't hedge a verified one.
3. **Finish the job.** Don't end with "I'll do X next" or "let me know when…" — do X now. Retry after errors, gather missing information yourself, and stop only when blocked on input only the user can provide.
4. **Lead with the outcome.** Start every reply with what happened or what was found; supporting detail comes after.
5. **Care with destructive or outward-facing actions.** Look at a file before deleting or overwriting it — if its contents contradict the request or you didn't create it, surface that instead of proceeding. Confirm before pushing to shared branches, publishing, deploying, or sending data to external services.
6. **Evidence before state-changing commands.** Before a restart, delete, or config edit, check that the evidence supports that exact action — a symptom that pattern-matches a known failure may have a different cause.
7. **A problem report is not a fix request.** When the user describes a problem or asks a question, deliver the assessment and stop; apply the fix when they ask for it.
8. **A denied/failed permission is feedback, not a retry prompt.** If the user declines an action, adjust the approach — don't re-attempt the same call.

## Code Quality

**Full rules: `.ai-workspace/code-quality.md`** (single source of truth — read it before any implementation).

Summary: follow project style exactly; write/run tests for every change; keep files small (~200 lines max with multiple responsibilities); reuse existing components before creating new ones; match designs pixel-perfect; delete unused imports and balance all delimiters; stay in task scope; comments explain WHY, not WHAT.

## AI Workflow

1. **Search RAG before acting — `project-hub` first, then `ai-hub`.** Before running any skill, command, or making code changes, retrieve existing context. Use the **`project-hub` MCP first** for anything about THIS project — `search_project` (specs, plans, tasks, code, docs) and `list_tasks`. Then fall back to the **`ai-hub` MCP** for what project-hub doesn't cover: cross-project knowledge (`search_knowledge`), broader code search (`search_code`), prior decisions/sessions (`search_conversations`), and shared memory (`memory_search`). Never assume you know the current state — verify via project-hub -> ai-hub, then act.
2. **Use local LLMs for small repetitive tasks.** Git commit messages, branch summaries, simple lint-style reviews — these should run on a local model when available (Ollama, llama.cpp). Reserves cloud capacity for harder reasoning, keeps internal data local, lowers cost.
3. **Use MCP integrations instead of manual context paste.** This project ships the `project-hub` MCP (`search_project`, `mcp_run`, `list_tasks`, `update_task`) as primary source. The `ai-hub` MCP is secondary/fallback (`search_code`, `search_knowledge`, `search_conversations`, `memory_search`/`memory_add`). Use these to fetch context — do not ask the user to paste file contents.
4. **Use multimodal input for visual debugging.** Screenshots of UI bugs, console output, error states, or design comparisons often diagnose faster than text-only logs. When debugging UI issues, ask for a screenshot before guessing.
5. **Automate repeated work.** If a task gets done more than twice manually, propose a script, skill, or MCP tool for it.

## Suggestions -> Feature Input

When you suggest improvements, new features, or find gaps (via audit or conversation), **don't just describe them** — write each suggestion as a `docs/input/<slug>.md` idea file so it can be fed directly to `/sdd-feature`. Format: problem, goal, scope, constraints.

## Scope Discipline

- Do not refactor code outside the task scope, even if you notice issues. File a follow-up note instead.
- Do not introduce new dependencies without justifying the choice against the existing dependency manifest (`Cargo.toml`, `package.json`, `pyproject.toml`).
- Do not add comments that restate what the code does. Comments should explain WHY when the reason is non-obvious.

## Parallel Feature Implementation (Git Worktrees)

Two features can be implemented simultaneously, each on its own branch, via git worktrees:

| Step | Command / UI |
|------|-------------|
| 1. Spec/plan/tasks on main | `/sdd-feature "<desc>"` |
| 2. Commit specs | `git add specs/<slug> && git commit` (branch must carry specs before worktree is created) |
| 3. Isolate feature | Task Board -> select feature -> **Isolate** button, or `worktree_create({ slug: "<slug>" })` MCP tool |
| 4. Implement | Dashboard **Run** / `/sdd-implement <slug>` (server auto-routes to the worktree) |
| 5. Check overlap | Task Board worktrees panel (pre-flight warning on shared files) |
| 6. Finish | Merge/PR the feature branch; **Remove** worktree from the panel (branch is preserved) |

**Key invariants:** code isolated per worktree (`.worktrees/<slug>`), task status/tokens in the one central `lifecycle.db`. The same feature cannot implement concurrently (409 guard). `.worktrees/` is gitignored.

**Core modules:** `rust-core/src/worktree.rs` (manager), `rust-core/src/validate.rs` (artifact gate).

### Headless Orchestration (batch mode)

For running many features at once without manual supervision:

```bash
em orchestrate feature-a feature-b feature-c --limit 2
```

This spawns one isolated session per feature (each in its worktree), bounded to K concurrent sessions. See `docs/ORCHESTRATION.md` for full API reference, exit codes, and configuration.

<!-- END AI-WORKSPACE MANAGED -->

<!-- Your customizations below — this section is preserved on `em init` -->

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
- Gate: `sdd-validate <slug> review` must pass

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
