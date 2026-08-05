---
name: sdd-feature
description: Run the SDD pipeline for one feature end-to-end through tasks — specify → plan → tasks — with an artifact gate between phases. Stops after tasks for review; does NOT implement.
---

# SDD Feature — Gated Chain (specify → plan → tasks)

Drive one feature through the SDD pipeline: author the **spec**, then the **plan**, then the **tasks** — validating each artifact before moving on, and **stopping after tasks** so a human reviews before any code is written.

> If requirements are vague or undecided, run `/skill:sdd-clarify` first.

> **Critical rules:**
> 0. Never assume from images/HTML/Figma — mark `[NEEDS CLARIFICATION: I see X — please confirm]` and wait.
> 1. **Triage first** — classify XS/S/ML before authoring anything; XS skips the pipeline entirely.
> 2. **Never advance past a blocked gate** — stop, fix, re-validate, then continue.
> 3. **Stop after tasks** — do NOT implement; hand off to `/skill:sdd-implement`.

## Gate

After authoring each phase artifact, validate with `em validate`:

```bash
em validate <slug> <phase>   # phase ∈ spec|plan|testcases|tasks
```

- **Exit 1 (blocked)** → STOP. Fix the artifact, then re-run.
- **Exit 0 (passed)** → continue automatically to the next phase.
- **Exit 0 with warnings** → surface briefly, continue automatically.

## Input

`$ARGUMENTS` is the feature description (and optionally a Feature Code). Derive a kebab **slug** and number it:

```bash
ls specs/ | grep -E '^[0-9]{3}-' | sort | tail -1 | grep -oE '^[0-9]+'
```

Add 1, zero-pad to 3 digits, prepend: `{NNN}-{slug}`.

## WORKFLOW

### Step 0 — Triage

Classify XS / S / M/L from the description and estimated scope:

- **XS** (≤2 lines, ≤1 file, no behavior change) → skip pipeline; make the edit directly and stop.
- **S** (≤~40 lines, ≤3 files, no schema/interface change) → write only `specs/<slug>/change.md`; stop.
- **M/L** → run Steps 1–5 below.

### Step 0.5 — Clarify

Run `/skill:sdd-clarify`. If it returns unresolved items → **STOP** until the user answers them.

### Step 1 — Specify

Run `/skill:sdd-specify`. Write `specs/<slug>/spec.md`. Then gate: `em validate <slug> spec`.

### Step 2 — Plan

Run `/skill:sdd-plan`. Write `specs/<slug>/plan.md`. Then gate: `em validate <slug> plan`.

### Step 3 — Test Cases

Run `/skill:sdd-testcases`. Write `specs/<slug>/testcases.json`. Then gate: `em validate <slug> testcases`.

### Step 4 — Tasks

Run `/skill:sdd-tasks`. Write `specs/<slug>/tasks.md`. Then gate: `em validate <slug> tasks`.

### Step 5 — Stop

Do NOT implement. Report:

```
🧭 SDD FEATURE: <slug>
   ✅ specify   spec.md
   ✅ plan      plan.md
   ✅ testcases testcases.json
   ✅ tasks     tasks.md
▶ Next: /skill:sdd-implement <slug>
```

## Rules

- Triage first, always.
- Never advance past a blocked gate.
- Follow each phase skill faithfully.
- Don't fabricate — carry `[NEEDS CLARIFICATION]` forward.
