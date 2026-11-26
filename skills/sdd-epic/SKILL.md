---
name: sdd-epic
description: Run sdd-feature pipeline for every todo/planned feature in an epic — scope → confirm → iterate → report
tags: [sdd, epic, orchestration, pipeline]
---

# SDD Epic — Pipeline Orchestrator

Drive every `todo`/`planned` feature in an epic through the full SDD pipeline
(`sdd-feature`: specify → plan → testcases → tasks) sequentially, with a human
confirmation gate before starting and a roll-up report at the end.

For each feature slug, invoke the `sdd-feature` skill (`/sdd-feature <slug>`).
If your agent cannot invoke skills, read the `sdd-feature` skill file
(`commands/sdd-feature.md` in
installed projects) and follow it.

## Input

`$ARGUMENTS` is the epic ID — the `id` field in the `epics` array of `specs/features.json`
(e.g. `rust-migration`). If empty or not found, exit with an error.

---

## PHASE 1 — SCOPE

### Step 1.1 — Load epic

```bash
cat specs/features.json
```

Find the epic whose `id` matches `$ARGUMENTS`. If not found:

> **Error:** epic `'<id>'` not found in `features.json`. Check the id or run `/sdd-project-plan` first.
> Exit.

If `features.json` does not exist:

> **Error:** `specs/features.json` not found. Run `/sdd-project-plan` to generate it.
> Exit.

### Step 1.2 — Reconcile status (with graceful degradation)

```bash
em reconcile
```

If `em reconcile` is not available (command not found / non-zero exit), warn:

> ⚠️ `em reconcile` unavailable — using `features.json` status as-is.

### Step 1.3 — Build pipeline queue

From the epic's `features` array, classify each feature:

| Status | Action |
|---|---|
| `todo` or `planned` | **Include** in pipeline queue (process in order) |
| `in-progress` | **Skip** — tasks already imported; include in skipped list |
| `done` | **Skip** — already complete; include in skipped list |

If the queue is empty after classification:

> All features in epic `'<id>'` are already done or in-progress. Nothing to do.
> Exit cleanly.

### Step 1.4 — Scope summary

Print:

Read `output-templates.md` (scope summary section) for the exact format to print.

---

## PHASE 2 — CONFIRMATION GATE

Ask:

> Proceed with epic pipeline run? (y/n)

- **`n`** → print `Epic run cancelled.` and exit cleanly. No files created or modified.
- **`y`** → continue to Phase 3.

---

## PHASE 3 — PIPELINE LOOP

Process each feature in `pipeline_queue` **sequentially** (priority order from `features.json`).

Read `references/pipeline-loop.md` for the per-feature sub-steps: re-check status (§3.1), run sdd-feature sub-skill (§3.2), blocked gate handling with ⛔ format and `[s]`/`[a]` options (§3.3), and post-feature reconcile (§3.4).

---

## PHASE 4 — ROLL-UP REPORT

After all features in the queue are processed (or after an abort), print:

Read `output-templates.md` (roll-up report section) for the exact format to print.

---

## RULES

- **Sequential only.** Never process two features in parallel — cross-feature vocabulary
  consistency requires each spec to be complete before the next starts.
- **Skip detection before each feature.** Re-check via reconcile; skip if done/in-progress.
- **Confirmation gate is mandatory.** Never start pipeline work without an explicit `y`.
- **Blocked gate = stop that feature, not the whole run** (unless operator chooses abort).
- **Graceful degradation.** If `em reconcile` is absent, use `features.json` as-is and warn.
- **No implementation.** This skill drives spec/plan/testcases/tasks only. Never write code.
- **Collect, don't block on, advisory items.** `[NEEDS CLARIFICATION]` items are surfaced in
  the roll-up; they do not stop the pipeline.
