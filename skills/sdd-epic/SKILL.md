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
(`.claude/skills/sdd-feature.md`, or `.claude/commands/sdd-feature.md` in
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

```
🗺  SDD EPIC: <epic-name> (id: <id>)
   Pipeline queue  (<N> features):
     • <slug-1>  [todo]
     • <slug-2>  [planned]
     …
   Skipping (<M> features already done/in-progress):
     • <slug-A>  [done]
     …

   Estimates:
     Tokens:         ~<N×120>k tokens  (range: N×80k – N×150k)
     Pipeline time:  ~<N×15> min  (15 min/feature — AI spec → plan → testcases → tasks)
     Human time:     ~<N×10> min  (10 min/feature — spec review, plan review, task review + gates)
```

Token estimate: ~80–150k tokens per todo feature (medium-complexity pipeline run); midpoint ~120k.
Time estimates: ~15 min pipeline time and ~10 min human review time per feature.

---

## PHASE 2 — CONFIRMATION GATE

Ask:

> Proceed with epic pipeline run? (y/n)

- **`n`** → print `Epic run cancelled.` and exit cleanly. No files created or modified.
- **`y`** → continue to Phase 3.

---

## PHASE 3 — PIPELINE LOOP

Process each feature in `pipeline_queue` **sequentially** (priority order from `features.json`).

### For each feature slug:

#### 3.1 — Re-check status

```bash
em reconcile <slug>
```

(Gracefully degrade if unavailable.) Re-read the feature's current status from `features.json`.
If status is now `done` or `in-progress`: **skip** this feature (add to skipped list) and move on.

#### 3.2 — Run sdd-feature sub-skill

Invoke the `sdd-feature` skill for this `<slug>` (fallback: read the skill file and
follow it). This runs the full specify → plan → testcases → tasks pipeline with all gates.

Track any `[NEEDS CLARIFICATION]` items emitted per feature.

#### 3.3 — Gate failure handling

If the `sdd-feature` pipeline exits with a **blocked gate** (em validate exit 1, unresolved
errors after fix attempts):

```
⛔ BLOCKED: <slug>
   Gate: <phase>
   Errors: <summary>

   Options:
   [s] Skip this feature and continue the epic run
   [a] Abort the entire epic run
```

Wait for operator input:
- **`s`** → add `<slug>` to blocked list with error summary; continue to next feature.
- **`a`** → print roll-up report for completed features so far, then exit.

#### 3.4 — Post-feature reconcile

```bash
em reconcile <slug>
```

Updates `features.json` status for this slug before moving to the next feature.
(Gracefully degrade if unavailable.)

---

## PHASE 4 — ROLL-UP REPORT

After all features in the queue are processed (or after an abort), print:

```
📋 EPIC RUN COMPLETE: <epic-name>

   ✅ Advanced (<N> features):
      • <slug>  — spec + plan + testcases + tasks
      …

   ⛔ Blocked (<N> features):
      • <slug>  — <gate phase>: <error summary>
      …

   ⏭  Skipped (<N> features):
      • <slug>  — [done/in-progress/reconcile-updated]
      …

   Open clarifications:
      • <slug>: <[NEEDS CLARIFICATION] item>
      …

   Token estimate:  ~<total>k tokens used
   Est pipeline time:  ~<N×15> min total
   Est human time:     ~<N×10> min total

   Next: /sdd-implement <slug>  (or War Room for role-based runs)
```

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
