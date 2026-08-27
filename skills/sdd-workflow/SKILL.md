---
name: sdd-workflow
description: "Use when working on any new feature, fix, or idea in this repo. Covers the FULL end-to-end pipeline (Idea → RAG → Spec → Plan → Tasks → Implement → Quality Gates). Automatically proceeds through all stages including implementation without pausing. Use /sdd-feature instead if you want to stop at tasks for human review before implementing. Use ONLY for ai-workspace project work following the SDD pipeline."
---

# SDD Workflow — ai-workspace

Every non-trivial idea or feature follows this pipeline end-to-end. **Do not jump straight to coding.**

> **Difference from `/sdd-feature`:** `sdd-feature` stops after tasks for human review. `sdd-workflow` runs the full pipeline through implementation and quality gates **automatically without pausing** for user approval between stages.

## Execution Flow

This skill runs **continuously** through all stages:

1. **Stage 1**: Write input doc → `docs/input/<slug>.md`
2. **Stage 2**: Index → `index_project({ changed: true })`
3. **Stage 3**: Plan → **[subagent]** invoke `/sdd-feature <slug>` → commit specs → **auto-proceed**
4. **Stage 3b**: Behaviors → **[subagent]** invoke `/sdd-behaviors <slug>` → commit behavior store → **auto-proceed**
5. **Stage 4**: Implement → **[subagent]** invoke `/sdd-implement <slug>` → **auto-proceed**
6. **Stage 5**: Quality gates → **[subagent]** review → security → lint → e2e → behavior audit → mark done

**No pausing between stages.** Gates only stop the workflow on actual failures (validation error, lint failure). When gates pass (exit 0, even with warnings), **proceed automatically** to the next stage without waiting for user approval.

## Context Isolation (Subagent Handoffs)

Stages 3, 3b, 4, and 5 each run in a **fresh subagent** spawned via the `Agent` tool. This prevents accumulated conversation history from bloating token cost across a long pipeline. All state is handed off through committed git artifacts on disk — the subagent reads them fresh.

**Handoff rule:** Always `git commit` artifacts before spawning the next subagent. The committed files are the sole source of truth — never pass conversation text as handoff data.

## Stage 1 — Capture

Write a short input doc to `docs/input/<slug>.md`:

- Problem statement
- Goal and success criteria
- Known constraints
- Rough scope (small / medium / large)

One file per idea. Use a short kebab-case slug.

## Stage 2 — Index (RAG)

After writing the input doc, re-index so agents can retrieve it as context:

```
index_project({ path: "<project-root>", largeOnly: false })   # full re-index
index_project({ path: "<project-root>", largeOnly: true })    # large files only (fast)
```

> Fallback (if MCP unavailable): `em index --changed` or `em index`

## Stage 3 — Plan (gated) [subagent]

**Spawn a subagent** via the `Agent` tool with this prompt (substituting `<slug>` and `<input_doc>`):

```
Run the SDD planning pipeline for feature "<slug>".
Input doc is at: docs/input/<slug>.md

Steps:
1. Invoke /sdd-feature <slug> — this runs specify → plan → testcases → tasks.
   It produces specs/<slug>/{spec.md, plan.md, testcases.json, tasks.md}.
   Each phase is gated — proceed automatically when gates pass; stop only on exit 1.
2. Once /sdd-feature completes successfully, commit:
   git add specs/<slug> && git commit -m "feat(<slug>): add spec/plan/tasks"
3. Report: SUCCESS or FAILED with the error message.
```

Wait for the subagent to return. If it reports SUCCESS, **proceed immediately to Stage 3b**. If FAILED, surface the error to the user and stop.

## Stage 3b — Behaviors [subagent]

**Spawn a subagent** via the `Agent` tool with this prompt:

```
Generate the behavior store for feature "<slug>".
Spec artifacts are at: specs/<slug>/ (already committed to git — read them fresh).

Steps:
1. Invoke /sdd-behaviors <slug>
   This produces specs/<slug>/behaviors.json — the independent oracle for test generation.
2. Once complete, commit:
   git add specs/<slug>/behaviors.json && git commit -m "feat(<slug>): add behavior store"
3. Report: SUCCESS or FAILED with the error message.
```

Wait for the subagent to return. If SUCCESS, **proceed to the Submodule branch gate**, then Stage 4. If FAILED, surface the error and stop.

### Submodule branch gate (run before Stage 4)

Before implementing, ensure every submodule that will be touched is on the correct feature branch.

Invoke `/ws-submodule-sync <slug>` if the feature touches submodules:

- If all affected submodules are confirmed on `feature/<slug>` → proceed to Stage 4.
- If any submodule is on a wrong branch, detached HEAD, or has uncommitted changes → **BLOCKED**. Resolve and re-run `/ws-submodule-sync` before continuing.
- If no submodules are touched by this feature → skip this check and proceed to Stage 4.

## Stage 4 — Implement & Track [subagent]

**Spawn a subagent** via the `Agent` tool with this prompt:

```
Implement feature "<slug>" using the SDD pipeline.
All spec artifacts are at: specs/<slug>/ (committed to git — read them fresh).
Tasks are already imported into the lifecycle database by the planning phase.

Steps:
1. Invoke /sdd-implement <slug>
   This executes all tasks in specs/<slug>/tasks.md, respects dependencies,
   and auto-tracks task status in the lifecycle database.
   Do not pause for approval — run continuously through all tasks.
2. Report: SUCCESS (all tasks done) or FAILED with the failing task and error.
```

Wait for the subagent to return. If SUCCESS, **proceed immediately to Stage 5**. If FAILED, surface the error and stop.

## Stage 5 — Post-Implementation Quality Gates [subagent]

**Spawn a subagent** via the `Agent` tool with this prompt:

```
Run all post-implementation quality gates for feature "<slug>".
Implementation is committed to git — read changed files fresh via: git diff main...HEAD

Run these gates in order. Each gate must pass before proceeding to the next.

### 5a. Full Feature Review
Invoke /ws-review or review the diff manually:
  git diff main...HEAD --stat
  git diff main...HEAD
Check: correctness, consistency, scope creep, missing tests.
If issues found → fix and commit as "fix(<slug>): <description>", re-run review.
Proceed to 5b when review passes.

### 5b. Security Scan
Invoke /ws-security or scan changed files (git diff main...HEAD --name-only).
Check: auth/authz flows, injection chains, missing rate limiting/validation, hardcoded secrets.
If issues found → fix and commit as "security(<slug>): <description>".
Proceed to 5c when scan passes.

### 5c. Final Lint
Invoke /ws-lint. Fallbacks:
- Rust: cargo fmt --all -- --check && cargo clippy --all -- -D warnings
- JS/TS: npx eslint . --quiet or npm run lint
- Python: ruff check .
For mechanical lint failures (unused import, formatter disagreement, trivial typo) with no logic change needed, delegate to a cheap subagent: `run_subagent({ runner: "local", prompt: "Fix this lint error:\n<error>\n\nCode:\n<snippet>" })` — apply the patch and re-run lint.
Fix and commit if needed, re-run until clean. Proceed to 5d when lint passes.

### 5d. E2E Tests (web-UI projects only)
For web-UI projects: invoke /sdd-e2e <slug> to run Playwright tests from testcases.json.
If tests fail → fix, commit as "fix(<slug>): e2e failures", re-run until clean.
Skip for non-UI projects (CLI tools, libraries, backend-only services).
Proceed to 5e when tests pass (or skipped).

### 5e. Behavior Audit
Invoke /sdd-behavior-audit <slug>.
- Divergences → fix code or spec, commit as "fix(<slug>): align with BH-NNN"
- Untested P1 behaviors → add missing tests
- Untested P2/P3 → add to backlog via update_task
- Stale tests → remove, commit as "test(<slug>): remove stale assertion for BH-NNN"
If specs/<slug>/behaviors.json does not exist, skip this gate.

### 5f. AC Coverage Check
Invoke /sdd-audit <slug> in spec AC-matrix mode.
Reads specs/<slug>/spec.md ACs; locates implementation evidence; produces specs/<slug>/ac-coverage.md.
- ❌ MISSING ACs → fix inline (S) or open sdd-feature (ML); do NOT mark done with MISSING ACs
- ⚠️ PARTIAL ACs → document limitation in task update; treat as MISSING if unintentional
- ✅ NEW / 📎 PRE-EXISTING → acceptable; commit ac-coverage.md
If spec.md does not exist (S-lane or direct implementation), skip this gate.

### 5g. Mark Done
After all gates pass, run:
  update_feature_status({ slug: "<slug>", status: "done" })
Do not mark done until all applicable gates pass.

Report: DONE (all gates passed) or BLOCKED at gate <5x> with the issue.
```

Wait for the subagent to return. If DONE, the workflow is complete. If BLOCKED, surface the gate and issue to the user.

## Exception paths

| Situation                              | Use instead                  |
| -------------------------------------- | ---------------------------- |
| Small bugfix (< 10 lines, obvious fix) | `/sdd-fix` command           |
| One-line edit with no ripple effects   | Skip pipeline, edit directly |
| Parallel features                      | See worktree-workflow skill  |

## Key file locations

| Path                              | Purpose                 |
| --------------------------------- | ----------------------- |
| `docs/input/<slug>.md`            | Idea capture            |
| `specs/<slug>/spec.md`            | Requirements            |
| `specs/<slug>/plan.md`            | Architecture plan       |
| `specs/<slug>/testcases.json`     | Manual test cases       |
| `specs/<slug>/tasks.md`           | Implementation tasks    |
| `specs/<slug>/behaviors.json`     | Behavior store (oracle) |
| `.em-sdd/data/lifecycle.db` | Task status + tokens    |
| `em validate <slug> <phase>`      | Artifact gate CLI       |

## Conventions

- `just` targets are defined in `Justfile` at the repo root.
- Feature slugs must be kebab-case, no spaces.
- Task IDs follow `AIW-<FEAT>-<ROLE>-<NNN>` format.
- Commit specs before creating a worktree — the branch must carry specs.
