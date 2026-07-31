---
name: sdd-fix
description: Diagnose and fix bugs with root cause analysis
---

Diagnose and fix a bug using structured analysis.

## Instructions

1. Search for related code, past fixes, and context around the bug area
2. Read `specs/constitution.md` for project principles
3. Check `.ai-workspace/rules.json` for known bug patterns:
   ```bash
   cat .ai-workspace/rules.json | grep -A5 '"bug_patterns"'
   ```
   If a pattern matches the symptom: start RCA from the `check` field — skip re-deriving known causes.
4. Inspect the buggy code and related files

## Bug description

$ARGUMENTS

## Triage

- **Mechanical** (typo, unused import, off-by-one in a single expression) → fast patch, skip to Phase 3.
- **Logic / design** (wrong algorithm, missing auth check, data race, architectural flaw) → full Phase 1→3.

## Phase 1: Root Cause Analysis

Write `specs/{slug}/bugfix.md` with:

### Symptoms
- Observed behavior
- Expected behavior
- Steps to reproduce

### Investigation
- Trace the code path to find the exact file, function, and line where the bug originates
- Explain WHY the bug occurs (not just WHERE)

### Root Cause
- Single clear statement of the underlying cause
- Distinguish root cause from symptoms

### Impact
- Files affected
- Tests that would catch this
- Risk of regression

## Phase 2: Fix Plan

Before touching code:
1. Write the fix approach in `bugfix.md`
2. Identify the minimal change (avoid over-engineering)
3. If the root cause is a recurring pattern — add it to `.ai-workspace/rules.json` `bug_patterns`

## Phase 3: Implement

1. Make the minimal fix
2. Write or update a test that would have caught this bug
3. Run lint: `/skill:ws-lint`
4. Run tests
5. Commit: `fix(<scope>): <what was wrong and what was changed>`

## Rules

- Fix the root cause, not just the symptom
- One fix per commit
- Never skip the test step — a fix without a test is incomplete
