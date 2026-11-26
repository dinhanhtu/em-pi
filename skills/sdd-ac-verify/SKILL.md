---
name: sdd-ac-verify
description: Verify every acceptance criterion in a spec against the current codebase. Produces specs/<slug>/ac-coverage.md with ✅ NEW | 📎 PRE-EXISTING | ⚠️ PARTIAL | ❌ MISSING per AC. Called by sdd-audit (slug mode) and sdd-implement (post-batch). Run any time to check coverage mid-implementation.
tags: [sdd, audit, ac-matrix, verification, traceability]
---

# SDD AC Verify — Acceptance Criterion Coverage

Given a feature slug, read every acceptance criterion from `specs/<slug>/spec.md` (or
the source input doc), locate the implementation evidence in the codebase for each one,
and write a machine-readable `specs/<slug>/ac-coverage.md`.

This is the shared primitive used by:
- `sdd-audit <slug>` — standalone coverage check after implementation
- `sdd-implement` post-batch step 4b — confirms all ACs are satisfied before closing the feature
- `sdd-refactor` step 7 — confirms refactor did not regress any ACs

## Input

`$ARGUMENTS` = feature slug (e.g. `027-project-config-dashboard`)

## Step 1 — Load ACs

1. Try `specs/<slug>/spec.md` first — find the Acceptance Criteria section.
   ACs are typically a numbered or bulleted list; extract each as a separate item.

2. If `spec.md` is absent, fall back to `docs/input/<slug>/description.md` or
   the input doc named in `specs/<slug>/plan.md`.

3. If `testcases.json` exists, cross-reference: each TC maps to one or more ACs.
   Use this to pre-fill evidence pointers for TCs that have been run.

4. If no AC source can be found → report `⚠ No AC source for slug <slug>` and stop.

## Step 2 — Classify each AC

For each AC, use `search_project` and targeted `mcp_run` reads to find evidence.

### Status definitions

| Status | Symbol | When to use |
|--------|--------|-------------|
| **NEW** | ✅ | Code that satisfies this AC was added/changed as part of this feature |
| **PRE-EXISTING** | 📎 | AC is satisfied by code that predates this feature (defence-in-depth, existing logic) |
| **PARTIAL** | ⚠️ | AC is met for some inputs/paths but not all, or only in one of the two required views |
| **MISSING** | ❌ | No implementation evidence found anywhere in the codebase |

### Evidence citation format

`<relative-file-path>:<line-range>` — e.g. `src/timesheet-dashboard/timesheet-dashboard.service.ts:42-45`

For MISSING: cite what was searched and why nothing matched.

### Structural gap checks (run once, not per-AC)

In addition to the AC-by-AC check, scan for these cross-cutting issues:

1. **Guard parity** — if a formula, guard, or rule appears at a summary/aggregate level,
   check all expand/sub-row/detail helpers for the same guard. Mismatch = structural gap.

2. **Symbol duplication** — identical or near-identical function bodies defined in ≥2 files.
   Use `ast_grep` or hash function bodies. Report file:line pairs.

3. **Label/naming drift** — spec names a concept one way; rendered UI label differs.
   Use `search_project` to locate render sites and compare against spec wording.

4. **Scope completeness** — spec says "applies to both Project view and Member view".
   Verify both table components were updated, not just one.

## Step 3 — Write ac-coverage.md

Write `specs/<slug>/ac-coverage.md`:

Read `references/ac-coverage-template.md` §1 for the exact structure: title/date header, Summary metric table, AC Matrix (# / criterion / status / evidence), Gap Findings `[F01]` (Severity/Type/Where/What/Fix/Route), Structural Gaps `[S01]`.

## Step 4 — Return verdict

Report a summary line for callers:

```
AC Coverage: N/N pass (✅ N NEW · 📎 N PRE-EXISTING · ⚠️ N PARTIAL · ❌ N MISSING)
Structural gaps: N
Artifact: specs/<slug>/ac-coverage.md
```

Exit condition for callers:
- **All ACs ✅/📎**: feature is AC-complete. Caller may mark done.
- **Any ❌ MISSING**: feature is NOT complete. Caller must NOT mark done.
- **Any ⚠️ PARTIAL**: caller decides — document if by design, else treat as MISSING.

## Rules

- Never mark a feature done when any AC is ❌ MISSING
- PRE-EXISTING is not a gap — pre-existing code satisfying an AC is valid and expected
- PARTIAL needs a human call: is the partial coverage intentional (scope limit) or a bug?
- Structural gaps are separate from AC gaps — report both; fix separately
- If you cannot locate evidence for an AC but the feature is clearly working,
  note `[INFERENCE]` and explain why you believe it is satisfied without direct code evidence
