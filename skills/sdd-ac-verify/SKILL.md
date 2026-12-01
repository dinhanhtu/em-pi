---
name: sdd-ac-verify
description: Verify every acceptance criterion in a spec against the current codebase. Produces specs/<slug>/ac-coverage.md with ✅ NEW | 📎 PRE-EXISTING | ⚠️ PARTIAL | ❌ MISSING per AC. Called by sdd-audit (slug mode) and sdd-implement (post-batch). Run any time to check coverage mid-implementation.
tags: [sdd, audit, ac-matrix, verification, traceability]
---

# SDD AC Verify — Acceptance Criterion Coverage

Given a feature slug, list every acceptance criterion in `specs/<slug>/spec.md`, find the implementation
evidence for each in the codebase, and keep the result in `specs/<slug>/ac-coverage.md`.

Used by:
- `sdd-audit <slug>` — standalone coverage check after implementation
- `sdd-implement` post-batch step 4b — confirms all ACs are satisfied before closing the feature
- `sdd-refactor` step 7 — confirms the refactor did not regress any AC

`$ARGUMENTS` = feature slug (e.g. `027-project-config-dashboard`).

## Step 1 — Generate the matrix

```bash
em ac-verify <slug>
```

Extracts the ACs, attaches the manual testcases and test files that cite each AC's ID, and writes the
report. Prints the verdict line and any ACs no test cites. Exit 0.

**What counts as an AC:** list items under an `Acceptance Scenarios` / `Acceptance Criteria` heading or
bold label (ID `US<story>-AC<n>`, or the item's own leading ID such as `AIW-X-FR-001`), and bold-ID
paragraphs under an `Acceptance Criteria` heading. Success Criteria and the FR list are not ACs. No
`spec.md`: it falls back to `docs/input/<slug>/description.md`, then `docs/input/<slug>.md`; none of those
(or no criteria in it) is an error — report `⚠ No AC source for slug <slug>` and stop. If the spec's ACs
are written some other way, the command finds none: say so rather than hand-building the matrix.

The `Tests` column is generated and only shows that a test or testcase *mentions* the AC's ID, not that it
asserts it. It never sets a status.

## Step 2 — Classify each AC (your job)

Every row starts `❔ unreviewed`. For each, use `search_project` and targeted reads to find the code, then
edit the row's **Status** and **Evidence** cells in `specs/<slug>/ac-coverage.md`:

| Status | When |
|--------|------|
| `✅ NEW` | code that satisfies the AC was added or changed in this feature |
| `📎 PRE-EXISTING` | satisfied by code that predates the feature (defence-in-depth, existing logic) — not a gap |
| `⚠️ PARTIAL` | met for some inputs or paths only, or in one of two required views |
| `❌ MISSING` | no implementation evidence anywhere; cite what was searched and why nothing matched |

Evidence is `relative/path.ts:42-45`. If the feature clearly works but you cannot find direct evidence, mark
the status you believe and write `[INFERENCE]` plus why in the evidence cell. Verdicts are kept on re-run
while the AC's text is unchanged; if the spec text changes the row returns to unreviewed and notes the old
verdict.

## Step 3 — Structural gaps (once, not per AC)

Record anything found in the report's review block (`<!-- review:start -->` … `<!-- review:end -->`), as
`[F01]` findings (Severity Critical/Medium/Low · Type bug/gap/inconsistency · Where `file:line` · What ·
Fix · Route: XS inline | S: sdd-fix | ML: sdd-feature) and `[S01]` structural gaps:

1. **Guard parity** — a formula, guard or rule at summary level but missing in expand/sub-row/detail helpers.
2. **Symbol duplication** — near-identical function bodies in two or more files (`em reuse-catalog` flags
   duplicates; `ast_grep` for the rest). Give file:line pairs.
3. **Label/naming drift** — the spec names a concept one way, the rendered UI another.
4. **Scope completeness** — "applies to both Project view and Member view": verify both were updated.

## Step 4 — Verdict

```bash
em ac-verify <slug> --check
```

Re-writes the report (your edits are kept), prints the verdict line, and **exits 1 while any AC is
`❌ MISSING` or still unreviewed** (`⚠️ PARTIAL` does not fail it). Report to the caller:

```
AC Coverage: N/N pass (✅ N NEW · 📎 N PRE-EXISTING · ⚠️ N PARTIAL · ❌ N MISSING · ❔ N unreviewed)
Structural gaps: N
Artifact: specs/<slug>/ac-coverage.md
```

- All ✅/📎: the feature is AC-complete; the caller may mark it done.
- Any ❌: the feature is NOT complete; the caller must not mark it done.
- Any ⚠️: needs a human call — document it if the partial coverage is by design, otherwise treat it as MISSING.

## Rules

- Never mark a feature done while any AC is ❌ MISSING.
- PRE-EXISTING is not a gap.
- Structural gaps are separate from AC gaps: report both, fix separately.
- Do not claim an AC is covered because a test cites its ID — read the test or the code.
