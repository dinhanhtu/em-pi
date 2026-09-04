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

Read `.claude/skills/sdd-workflow/subagent-prompts.md` (Stage 3 section) for the verbatim prompt to paste.

Wait for the subagent to return. If it reports SUCCESS, **proceed immediately to Stage 3b**. If FAILED, surface the error to the user and stop.

## Stage 3b — Behaviors [subagent]

**Spawn a subagent** via the `Agent` tool with this prompt:

Read `.claude/skills/sdd-workflow/subagent-prompts.md` (Stage 3b section) for the verbatim prompt to paste.

Wait for the subagent to return. If SUCCESS, **proceed to the Submodule branch gate**, then Stage 4. If FAILED, surface the error and stop.

### Submodule branch gate (run before Stage 4)

Before implementing, ensure every submodule that will be touched is on the correct feature branch.

Invoke `/ws-submodule-sync <slug>` if the feature touches submodules:

- If all affected submodules are confirmed on `feature/<slug>` → proceed to Stage 4.
- If any submodule is on a wrong branch, detached HEAD, or has uncommitted changes → **BLOCKED**. Resolve and re-run `/ws-submodule-sync` before continuing.
- If no submodules are touched by this feature → skip this check and proceed to Stage 4.

## Stage 4 — Implement & Track [subagent]

**Spawn a subagent** via the `Agent` tool with this prompt:

Read `.claude/skills/sdd-workflow/subagent-prompts.md` (Stage 4 section) for the verbatim prompt to paste.

Wait for the subagent to return. If SUCCESS, **proceed immediately to Stage 5**. If FAILED, surface the error and stop.

## Stage 5 — Post-Implementation Quality Gates [subagent]

**Spawn a subagent** via the `Agent` tool with this prompt:

Read `.claude/skills/sdd-workflow/subagent-prompts.md` (Stage 5 section) for the verbatim prompt to paste.

Wait for the subagent to return. If DONE, the workflow is complete. If BLOCKED, surface the gate and issue to the user.

Read `.claude/skills/sdd-workflow/reference.md` for exception paths, key file locations, and conventions.
