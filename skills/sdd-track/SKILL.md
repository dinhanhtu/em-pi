---
name: sdd-track
description: Reconcile task tracking for a feature — set real time/tokens/implementer on done tasks, flagged estimates (tokens + AI time + human time) on not-done tasks. Idempotent (real data never overwritten).
tags: [sdd, tracking, tokens, implementer, estimates]
---

# SDD Track — Reconcile Task Tracking

Backfill or fix up tracking data for a feature's tasks after implementation:
- **Done tasks**: set measured `time_spent_mins`, `total_tokens`, `implementer_type`, `implementer_model`; `tokens_estimated=0` only when the figure is measured, not derived
- **Not-done tasks**: set estimated `total_tokens` (`tokens_estimated=1`), `ai_time_estimate_mins`, and `human_time_mins`; NO time change, NO status change
- **Idempotent**: real data is NEVER overwritten with an estimate, and `ai_time_estimate_mins` is fill-if-empty at the DB layer (an existing import estimate survives any update)

## Feature

$ARGUMENTS

Provide a feature slug. If empty, ask which feature to reconcile.

## Implementer info (required for done tasks)

Before running, you must know:
- **Your agent type**: `claude`, `gemini`, or `human`
- **Your model**: e.g. `opus-4.8`, `sonnet-4.6`, `3-pro`, `3-flash`

If calling this from `/sdd-implement`, you already know these — use them.
If called manually, use the context you're running in.

## Estimate sources (in priority order)

For each task, derive the three estimates — **tokens**, **AI time**, **human time** — from the first source that yields a value:

1. **`list_tasks` output** — tasks imported with the current parser already show `[~Nk tok est]` and `[est: ai ~Nm, human ~Nm]`. If a value is already present, do not recompute it.
2. **Description suffix** — older imports may still carry the raw `(~Nm, ~Nk tok, human ~Nm)` suffix in the description. Parse with:
   - AI time: `~(\d+(?:\.\d+)?)m` (first `m`-suffixed segment)
   - Tokens: `~(\d+(?:\.\d+)?)k\s*tok` → `N * 1000`
   - Human time: `human\s*~?(\d+(?:\.\d+)?)([mh])` → minutes (`h` → `* 60`)
3. **`specs/<slug>/tasks.md`** — look up the task ID line and parse its estimate suffix with the same regexes.
4. **Phase-type defaults** — when no explicit estimate exists anywhere. These are priors, not
   measurements: any task filled from this table MUST carry `tokens_estimated=1`, including done
   tasks. Writing them as real is what makes the ledger uncalibratable for `/sdd-estimate`.

   | Phase keyword | Tokens | AI time | Human time |
   |--------------|--------|---------|------------|
   | Setup / Infra | 2000 | 3m | 5m |
   | Foundational / Data | 6000 | 6m | 10m |
   | User Story / US | 22000 | 15m | 30m |
   | Polish / QA / Fix | 21000 | 12m | 20m |

## Instructions

1. Call `list_tasks` to get all tasks for the feature (output includes time, tokens, and estimates per task)
2. For **each `done` task**:
   - If real tokens already present (`[N tok]` without `est`) → skip token update
   - Otherwise: call `update_task` with `total_tokens`, `implementer_type`, `implementer_model`.
     Set `tokens_estimated=0` **only** if the figure came from a measurement source (`em
     session-tokens` on a session JSONL, or a test-runner/API report). A value derived from
     context, a sibling task, or the Step 4 table is an estimate → `tokens_estimated=1`.
   - If you know exact time, set `time_spent_mins` too
   - If the task shows no `ai` estimate, pass `ai_time_estimate_mins` from the estimate sources above (fill-if-empty — safe to always send)
   - If the task shows no `human` estimate, pass `human_time_mins` as well

3. For **each `todo` or `in-progress` task**:
   - If real tokens already present → skip token update (real data wins)
   - Derive **tokens**, **AI time**, and **human time** from the estimate sources above
   - Call `update_task` with `total_tokens`, `tokens_estimated=1`, `ai_time_estimate_mins`, `human_time_mins`
   - **Do NOT set `status`, `time_spent_mins`, or `implementer_*`** for not-done tasks

4. Run is idempotent — safe to call twice: real tokens survive, `ai_time_estimate_mins` only fills empty slots, `human_time_mins` converges to the same derived value

## Report when done

```
📊 /sdd-track: <feature>

Done tasks reconciled:   N  (implementer: <type>/<model>)
Estimated (not done):    N  (tokens_estimated=1)
Skipped (real data):     N
Total:                   N

Estimate totals (not-done tasks):
  Tokens:      ~Nk
  AI time:     ~Nm
  Human time:  ~Nm
```

## Rules

- **Never fabricate time spent** for not-done tasks — `time_spent_mins` stays at 0 or its current value; estimates go in `ai_time_estimate_mins` / `human_time_mins` only
- **Never flip status** — a todo task stays todo
- **Real wins** — `tokens_estimated=0` + `total_tokens>0` → skip, don't overwrite
- **Defaults are never real.** The Step 4 table and any context-derived figure require `tokens_estimated=1`, even on done tasks. Mislabelling an estimate as real destroys the ledger's value for `/sdd-estimate` — it cannot distinguish measurement from prior, so it silently calibrates on its own guesses.
- **Import estimates win** — `ai_time_estimate_mins` is fill-if-empty in the DB; sending it for a task that already has one is a no-op, never an overwrite
- If you cannot determine the real token count for a done task, use the same estimate sources as not-done tasks but set `tokens_estimated=1` (honest flagging beats fake precision)
