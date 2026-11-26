# Mode 3 — Plan (pipeline orchestration)

**Purpose:** Drive the full SDD planning pipeline — from raw idea to a reviewed task list
ready for implementation. Helps the user pick the right pipeline entry point, run each
phase, review artifacts, and track what's been done.

Triggered by: `/ws-cowork plan`, "plan mode", "spec this feature", "run the pipeline",
"plan this feature", "sdd-feature", "run sdd-workflow"

## Entry flow

1. Detect project root and load project rules silently.
2. Check for an existing idea file in `docs/input/` or an active spec under `specs/`.
   - If a slug or topic is named, locate or create the input file.
   - If nothing exists, run the **capture** op first (same as cowork mode).
3. Determine pipeline position: which phases are already done for this slug?
   - Look for `specs/<slug>/spec.md`, `plan.md`, `tasks.md`.
   - Report what exists and what's missing.
4. Recommend the correct entry point (see table below) and confirm with the user before
   running anything.

## Pipeline entry points

| Situation | Recommended skill | Notes |
|-----------|-------------------|-------|
| No spec yet, want full pipeline + review gate | `/sdd-feature <slug>` | Runs specify→plan→SA review→tasks; stops before implement for human review |
| No spec, want full pipeline including implement | `/sdd-workflow <slug>` | Full automated run; no review gate |
| Entire epic needs planning in one batch | `/sdd-epic` | Runs `sdd-feature` for every todo/planned epic feature |
| Multiple features need a prioritized backlog first | `/sdd-project-plan` | Generates epics + feature list from docs |
| Spec exists, needs plan only | `/sdd-plan <slug>` | Produces architecture + file structure + API design |
| Plan exists, needs SA review | `/sdd-sa-review <slug>` | Arch alignment, coupling risks, NFR check, ADR |
| SA review done, needs task list | `/sdd-tasks <slug>` | Granular task checklist with IDs and estimates |
| Task list done, needs board import | `/sdd-import <slug>` | Parses `tasks.md` into `lifecycle.db` |

## Phase tracking

After each phase completes, update plan state internally:

```
docs/input/<slug>.md   → captured
specs/<slug>/spec.md   → specified
specs/<slug>/plan.md   → planned
specs/<slug>/tasks.md  → tasks ready
lifecycle.db           → imported, ready for implement
```

Report the current position and next step after every skill completes.
Offer to run the next phase or hand off to implement.

## Artifact gate

Before advancing any phase, confirm the current artifact is not empty or stub-only.
Run `/sdd-validate <slug> <phase>` on demand. If validation fails, surface the errors
and help resolve them before moving forward.

## Rules for plan mode

- **Never skip the intake gate on a new idea.** Run `/sdd-intake` before any spec work if
  the input doc hasn't passed intake yet.
- **Never start implement from plan mode.** Hand off to `/sdd-implement` explicitly.
- **Offer `/sdd-feature` over individual phases.** It runs the full chain correctly; only
  suggest individual phase skills when the user is mid-pipeline or needs a targeted re-run.
- **Checkpoint to cowork session.** If a cowork session is active, update it with the
  spec path, lane, and next step after each phase.
