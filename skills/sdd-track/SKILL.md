---
name: sdd-track
description: Reconcile task tracking for a feature — fill empty estimate slots (tokens + AI time + human time, flagged as estimates) and record the implementer on done tasks. Idempotent; measured data is never overwritten.
tags: [sdd, tracking, tokens, implementer, estimates]
---

# SDD Track — Reconcile Task Tracking

## Feature

$ARGUMENTS

Provide a feature slug. If empty, ask which feature to reconcile.

## Run

```bash
em track <slug> --implementer-type <claude|agy|human> --implementer-model <model>
em track <slug> --dry-run     # same summary, writes nothing
```

Pass your own agent type and model (e.g. `claude` / `opus-4.8`); a manual run uses the context you
are in. Omit them only when you cannot know — the command then leaves implementer fields empty.
The feature must be on the board first (`em import-tasks <slug>`).

## What it does

Fills **empty** slots only, per task, and prints the counts below. Nothing already present is changed.

- **Estimates** — AI time, human time and tokens, from the first source that has a value:
  1. the task row (`ai_token_estimate`, `ai_time_estimate_mins`, `human_time_mins`, or a flagged `total_tokens`)
  2. the raw `(~Nm, ~Nk tok, human ~Nm)` suffix in an older description
  3. the task's line in `specs/<slug>/tasks.md`
  4. phase-type priors: Setup/Infra 2000 tok · Foundational/Data 6000 · User Story 22000 · Polish/QA/Fix 21000
- **Tokens** — an empty `total_tokens` gets the estimate with `tokens_estimated=1`, on done tasks too.
  A prior is never a measurement; labelling it real would make `/sdd-estimate` calibrate on its own guesses.
- **Done tasks** — the implementer type/model is set when empty.
- **Not-done tasks** — estimates only. Status and `time_spent_mins` are never touched.
- **Measured tokens** (`tokens_estimated=0`, tokens > 0) are skipped, never overwritten.
- A task whose phase matches no prior and that has no estimate anywhere is listed as "No estimate
  available", not guessed.

Real measured time and tokens come from `em sync-metrics` (see `/sdd-sync-metrics`), not from here.

## Report

Relay the command's output:

```
track: <feature>
  Done tasks reconciled:  N  (implementer: <type>/<model>)
  Estimated (not done):   N
  Skipped (real tokens):  N
  Unchanged:              N
  Total:                  N
Estimate totals (not-done tasks): tokens ~Nk · AI time ~Nm · human time ~Nm
```

## Rules

- **Never fabricate time spent** for not-done tasks.
- **Never flip status.**
- **Real wins** — measured tokens are never replaced by an estimate.
- Do not hand-write estimates with `em update-task`; use this command so the flag stays correct.
