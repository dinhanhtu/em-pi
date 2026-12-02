---
name: sdd-behavior-audit
description: Audit gaps between the behavior store and implementation/tests — find untested behaviors, unspecified code, divergences, and stale rules
tags: [sdd, qa, audit, gap-analysis, behaviors]
---

# Behavior Gap Audit

Compares the project behavior ledger (`specs/behaviors/ledger.jsonl`, replayed) with the tests that cite it. Auditing
the **project store**, not a feature snapshot, is what catches a later feature breaking an earlier
feature's rule.

`em behavior-audit` does the mechanical half. Deciding whether code actually does what a rule says
is a reading task, and stays with you.

## Run

```bash
em behavior-audit [SLUG] [--check]
```

Writes `specs/<SLUG>/behavior-audit.md` (`specs/behavior-audit.md` without a slug; the slug's `specs/`
folder must exist) and prints the findings. Exit 0; with `--check`, exit 1 unless the audit is clean (no
untested P1, stale test, unknown ID or unreadable ledger line). A project still on the flat
`specs/behaviors.jsonl` is told to run `/sdd-behaviors-update migrate` first.

A behavior counts as **covered** when its exact ID appears in a test file or in a
`specs/*/testcases.json` (matched as a whole token: `BH-001` does not match `BH-0011` or `RENAME-BH-001`).
Test files: `*.test.*`, `*.spec.*`, `__tests__/`, `tests/`, `test/`, `e2e/`, `cypress/`, `tests.rs`,
`*_test.go`, `*_test.py`, `test_*.py`, `*.feature`. Mentions in source files or docs are not evidence.

| Finding | Meaning |
|---|---|
| 🟡 Untested P1 | active P1 behavior no test or testcase cites |
| 🟢 Untested P2/P3 | same, lower priority |
| ℹ️ Stale test | a test cites a `deprecated`/`superseded` behavior (the report names the replacement) |
| 🟡 Unknown ID | a test cites an ID shaped like the store's (`PREFIX-<n>`) that the store lacks |
| 🟡 Unreadable line | a ledger line that is not a valid entry (e.g. a `domain` outside the six); its behavior is not audited |

The coverage matrix splits each domain into automated, manual-only and untested.

## What the command does not decide

A cited ID proves a test *mentions* a behavior, not that it asserts it. These need you:

1. **Divergences** (🔴, code contradicts the rule). For each untested P1 behavior, and any behavior
   whose test looks thin, find the implementing code (`grep`/`search_project`) and compare it with the
   rule's given/when/then.
2. **Unspecified code**: implementation with no rule behind it, when you come across it.
3. **Cross-feature regressions**: when a divergent behavior belongs to an earlier feature, find which
   later commit changed the code (`git log -S`, `git blame`).

Record these inside the report's `<!-- review:start -->` … `<!-- review:end -->` block, one bullet per
finding: the behavior ID, `file:line`, what the code does, and the action (`/sdd-fix`, or update the
spec if the change was intentional). Re-running the command regenerates everything else and keeps that
block.

## Report to the user

```
BEHAVIOR AUDIT  (<n> active behaviors)
  Untested P1: <n>   Untested P2/P3: <n>   Stale tests: <n>   Unknown IDs: <n>   Unreadable lines: <n>
  Divergences: <the ones you confirmed, each with file:line | none found in the behaviors you reviewed>
  Report: <path>
```

Say which behaviors you read code for; do not claim "no divergences" for ones you did not check.

## Integration

- Run after spec updates or behavior-store changes.
- Untested behaviors feed `/sdd-testcases`; missing or wrong rules feed `/sdd-behaviors-update`.
- Divergences: fix code or spec, commit, re-run until `em behavior-audit --check` exits 0.

▶ Next (all gates green): mark feature done — `em update-feature-status <slug> done`
▶ Next (divergences found): fix code/spec, commit, re-run audit until clean

## Input

$ARGUMENTS
