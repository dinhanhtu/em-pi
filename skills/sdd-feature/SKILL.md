---
name: sdd-feature
description: Run the SDD pipeline for one feature end-to-end through tasks — specify → plan → tasks — with an artifact gate between phases (the same validator the War Room uses). Stops after tasks for review; does NOT implement.
tags: [sdd, pipeline, specify, plan, tasks, gated]
optional_tools: [classify]
---

# SDD Feature — Gated Chain (specify → plan → tasks)

Drive one feature through the SDD pipeline in a single run: author the **spec**, then the **plan**, then
the **tasks** — validating each artifact before moving on, and **stopping after tasks** so a human reviews
before any code is written (constitution IV: Human-in-the-Loop). This is a convenience wrapper over the
individual phase skills; it does NOT replace the War Room (use that for multi-agent / role-based runs).

> Read `references/input-quality.md` §1 for input document quality requirements (exact behavior, named actors, measurable targets, no open questions) and §2 for the four critical rules (never assume from visuals, triage first, never advance past blocked gate, stop after tasks).

For each phase, **invoke the phase skill** (`sdd-specify`, `sdd-plan`, `sdd-testcases`, `sdd-tasks`).
If your agent cannot invoke skills, read the phase skill file and follow it.

## The gate (between every phase)

After authoring a phase's artifact, run the shared validator — the **exact** check the War Room's
advance gate uses (`em validate`):

```bash
em validate <slug> <phase>     # exit 0 = pass, 1 = blocked; phase ∈ spec|plan|testcases|tasks
```

- **Exit 1 (blocked)** — a hard problem (artifact missing / empty stub / tasks.md with no task lines).
  **STOP the chain.** Report the errors, fix the artifact (or ask the user), then re-run this phase.
  Do NOT proceed to the next phase.
- **Exit 0 (passed)** — gate passed. **Continue automatically to the next phase** without pausing.
- **Exit 0 with warnings** — advisory (missing sections, leftover placeholders, unresolved
  `[NEEDS CLARIFICATION]`). Surface them briefly and **continue automatically** — warnings do not block the pipeline.

## Input

`$ARGUMENTS` is the feature description (and optionally a Feature Code). Read
`specs/constitution.md` for **PROJ** (e.g. EM). Derive a kebab **slug** and a short uppercase
**FEAT** code. If `specs/features.json` exists and the description matches a backlog entry, reuse its slug.

**Number the slug immediately** — before any triage or artifact work, compute the next available prefix:

```bash
ls specs/ | grep -E '^[0-9]{3}-' | sort | tail -1 | grep -oE '^[0-9]+'
```

Add 1, zero-pad to 3 digits, prepend: `{NNN}-{slug}`. If the backlog slug is already prefixed (`^[0-9]{3}-`), reuse it as-is. Use this numbered slug for all subsequent steps, directory paths, `em` commands, and MCP calls.

## WORKFLOW

### Step -2 — MAP INPUT DOCUMENTS

Read `references/pipeline-steps.md` for the full `em doc map` procedure, the `head -n | tail -n +` recipe, and the phase→sections table.

### Step -1 — WORKSPACE UPGRADE GATE

```bash
test -f .em-sdd/rules.json && echo "OK" || echo "MISSING"
```

**If `OK`** → continue to Step 0.

**If `MISSING`** — read `workspace-upgrade.md` for the full upgrade procedure (generates `rules.json`, extracts bug patterns from git history). Then continue to Step 0.

### Step 0 — TRIAGE (size the change, route to a lane)

Read `references/triage.md` for the full classifier fast-path JSON block, confidence threshold rules, lane routing detail (with `em update-task --lane` commands), ambiguity/override/escalation rules, and the implementation-detection check.

### Step 0b — SUBMODULE GATE

**Run this before authoring any artifact (all lanes, including XS/S).** Every submodule must be current before any work begins.

Read `submodule-gate.md` for the full gate procedure (Part A: pull latest; Part B: create feature branch for M/L). Or invoke `/ws-submodule-sync <slug>` to run both parts in one step.

**BLOCKED** if a feature branch cannot be created. Fix and re-run before proceeding to Step 1.

### Step 0.5 — CLARIFY (pre-spec decision gate)

**Always run before writing the spec.** Invoke `sdd-clarify` to scan all inputs (SRS, docs, images, HTML, Figma, prototypes) and extract every ambiguity into `specs/{slug}/clarifications.md`.

- Items found → **STOP**. Present clarifications table; do NOT proceed to Step 1 until every item is resolved.
- PASS (0 items) → continue automatically to Step 1.

Read `architecture-triggers.md` for the trigger-phrase → missing-decision table. Add a C or D row to `clarifications.md` for each trigger without a written answer.

### Step 1 — SPECIFY

Invoke the `sdd-specify` skill (fallback: read `<slug>/spec.md`). This also runs the deterministic
**Requirement Coverage Gate** producing `specs/<slug>/req-coverage.md`
— exits 1 on any orphan FR (invented, no REQ) or orphan REQ (SRS requirement silently dropped).
Then **gate**: `em validate <slug> spec`. If blocked (exit 1) → stop. If passed (exit 0) → continue automatically to Step 1b.

### Step 1b — BEHAVIORS

Invoke `sdd-behaviors`. Read `references/pipeline-steps.md` for the full why-here rationale, 4-step procedure, and deduplication detail.

No `em validate` gate. Present a brief summary, then continue automatically to Step 2.

### Step 2 — PLAN

Invoke the `sdd-plan` skill (fallback: read `<slug>/plan.md`, `data-model.md`, contracts, `architecture.json`). Then **gate**:
`em validate <slug> plan`. If blocked (exit 1) → stop. If passed (exit 0) → continue automatically to Step 3.

### Step 2.5 — SA REVIEW

Invoke `sdd-sa-review` on `specs/<slug>/plan.md`. Mandatory for M/L lane only. Produces `specs/<slug>/sa-review.md` and optionally `docs/decisions/ADR-NNN.md` (include counts in Step 5 report).

- **BLOCKED** — blocking issues in `sa-review.md` → STOP. Fix plan, re-run gate, re-run this step.
- **PASS / PASS WITH WARNINGS** — surface warnings, continue automatically to Step 3.

### Step 3 — TEST CASES

Invoke the `sdd-testcases` skill to produce:
- `specs/<slug>/testcases.json` — one test case per acceptance scenario, ITSM-compatible, traceable to US#/FR ids
- `specs/<slug>/tc-coverage.md` — FR coverage matrix proving every FR is referenced by at least one TC

Read `references/pipeline-steps.md` for the FR-coverage rationale. Gate: `em validate <slug> testcases`. If blocked (exit 1) → stop. If passed (exit 0) AND `tc-coverage.md` has no unresolved ❌ rows → continue automatically to Step 4.

### Step 4 — TASKS

Invoke the `sdd-tasks` skill (fallback: read `<slug>/tasks.md`; every User Story task carries `[TC:...]`/`[BH:...]` tags enabling TDD Step 1.5 in `/sdd-implement`). Then **gate**:
`em validate <slug> tasks`. If blocked (exit 1) → stop and fix. If passed (exit 0) → continue automatically to Step 4b.

### Step 4b — TRACE AUDIT

Invoke the `sdd-trace-audit` skill to check the full REQ→FR→TC→Task chain before handing off,
producing `specs/<slug>/trace-matrix.md`.

- **Any Critical finding** (REQ orphaned, FR unbacked) → **STOP**. Fix the spec (add the missing
  citation, or the missing FR), re-run `sdd-specify`'s Requirement Coverage Gate, then re-run this step.
- **TC/BH unimplemented, or task untested (⚠️)** → surface in the Step 5 summary, continue automatically.
- No `requirements-inventory.json` exists (intake was never run) → this step reports Hop 1 as `N/A`
  and continues; not a blocker for features without a formal SRS.

### Step 5 — STOP & SYNC (review checkpoint)

Do **not** implement. Read `references/pipeline-steps.md` and `step5-report-template.md` for the category list, token-recording command, register-feature command, import-tasks fallback, commitlint commands, and the exact summary block format.

### Step 6.5 — HARNESS CALIBRATION (after behavior-audit, before closing)

Run once all other gates are green. Read `harness-calibration.md` for the lint, replay, and baseline-recording procedure plus the harness report line to add to the Step 5 summary.

## RULES

- **Triage first, always.** Step 0 runs before any artifact is authored — XS skips the pipeline,
  S writes only `change.md`, M/L runs the full chain. The lane is recorded on the tracked row and
  is human-overridable before authoring. Never author a full spec/plan/tasks for an XS or S change.
- **Gated, not blind.** Never advance past a blocked gate (exit 1). The whole point of "through tasks" is
  a human review checkpoint before implementation — stop there, every time.
- Use the **shared validator** (`em validate`) — identical to the War Room's structural gate; do
  not reinvent the checks.
- Follow each phase skill faithfully; keep the globally-unique ID scheme and templates.
- Don't fabricate — carry `[NEEDS CLARIFICATION]` forward rather than guessing; list them in the report.
- Server-coupled steps in the phase skills (curls to `:3300`) are optional — skip if the dashboard is down.
- Stay in scope: author spec/plan/tasks only. No implementation, no code changes outside `specs/<slug>/`.
