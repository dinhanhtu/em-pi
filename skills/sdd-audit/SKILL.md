---
name: sdd-audit
description: Audit a feature implementation against its spec ACs (slug mode), or scan the em dashboard for gaps in UI, APIs, skills, docs, and config (dashboard mode). Use slug mode after implementing any feature.
tags: [sdd, audit, quality, consistency, ac-matrix]
---

# SDD Audit — Spec AC Matrix + Dashboard Gap Scan

Two modes depending on `$ARGUMENTS`:

- **`sdd-audit <slug>`** — spec AC-matrix mode: verify that the implementation satisfies every
  acceptance criterion in `specs/<slug>/spec.md`. Produces `specs/<slug>/ac-coverage.md`.
  Use after `sdd-implement` completes, or at any point to check coverage mid-implementation.
- **`sdd-audit`** (no args) or **`sdd-audit <category>`** — dashboard mode: scan the em
  dashboard for UI/API/skills/docs/data/config gaps. Categories: `ui`, `skills`, `api`, `docs`,
  `data`, `config`. Produces `docs/input/audit-{date}.md`.

> **Which to use?** After implementing a feature ticket → slug mode. Reviewing the em
> project dashboard for general health → dashboard mode.

## Instructions

1. Use `search_project` for existing context and prior audit findings
2. Detect mode from `$ARGUMENTS` (slug present → AC-matrix mode; else → dashboard mode)
## Mode A — Spec AC-Matrix (slug mode)

Invoked as: `sdd-audit <slug>`

### Step 1: Load ACs

Read `specs/<slug>/spec.md` and extract every acceptance criterion. AC lines are typically
in a numbered or bulleted list under an "Acceptance Criteria" heading. If the spec has a
`testcases.json`, cross-reference it — each TC maps to one or more ACs.

If no `spec.md` exists, fall back to reading the source input document
(`docs/input/<slug>/description.md` or similar) for the AC list.

### Step 2: For each AC, locate implementation evidence

Use `search_project` and targeted `mcp_run` reads to find the code that satisfies each AC.

Classify each AC with one of four statuses:

| Status | Meaning |
|--------|---------|
| ✅ **NEW** | Explicitly implemented as part of this change — file:line evidence in changed code |
| 📎 **PRE-EXISTING** | Satisfied by code that predates this change — still passes but wasn't added for this ticket |
| ⚠️ **PARTIAL** | Condition is met incidentally or only for a subset of the specified scope |
| ❌ **MISSING** | No implementation evidence found — the AC is not satisfied |

For every non-MISSING AC, cite the file and line range where the behaviour is implemented.

### Step 3: Identify gaps

For each ❌ MISSING or ⚠️ PARTIAL AC:
- Classify: bug (was implemented and broke) vs gap (never implemented) vs inconsistency (partly present)
- Assess severity: Critical (functional regression), Medium (visible UX gap), Low (polish/labelling)
- Propose a fix (one sentence) and whether it warrants a `sdd-fix` or a full `sdd-feature`

Additionally check for structural gaps the AC list does not cover:
- **Code duplication**: identical or near-identical function bodies in different files
  (use `ast_grep` or hash function bodies — flag matches)
- **Missing Rule 4 / guard parity**: if a formula or guard exists at the top-level summary,
  check that all expand/sub-row helpers use the same guard
- **Label/naming inconsistency**: spec names a concept one way; rendered label differs

### Step 4: Produce ac-coverage.md

Write `specs/<slug>/ac-coverage.md`:

Read `.claude/skills/sdd-audit/ac-coverage-template.md` for the full `ac-coverage.md` document template.

For each gap marked `sdd-feature`, also write `docs/input/<slug>-<finding-id>.md`.

---

## Mode B — Dashboard Gap Scan (dashboard mode)

Read `.claude/skills/sdd-audit/dashboard-checks.md` for the full category-by-category check commands and the output report template (only applicable to the em vanilla JS dashboard).

## Rules

- **Search RAG before auditing** — check for prior audit findings
- Be specific: file paths, line numbers, exact gap description
- Distinguish bugs (broken) from gaps (missing) from inconsistencies (present but wrong)
- **Slug mode**: report with severity + AC status; distinguish NEW vs PRE-EXISTING
- **Dashboard mode**: don't fix anything — report only
- Group findings by severity (Critical → Medium → Low)
- If a finding warrants a new feature, write the idea file to `docs/input/`

When finished, report: total ACs checked (slug mode) or total findings (dashboard mode),
breakdown by status/severity, and how many idea files generated for `/sdd-feature`.

