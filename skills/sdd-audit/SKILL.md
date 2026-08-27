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

```markdown
# AC Coverage — <slug> — <DATE>

## Summary
- Total ACs: N
- ✅ NEW: N  📎 PRE-EXISTING: N  ⚠️ PARTIAL: N  ❌ MISSING: N
- Structural gaps: N

## AC Matrix

| # | Acceptance Criterion | Status | Evidence |
|---|---------------------|--------|----------|
| 1 | "..." | ✅ NEW | `service.ts:42` |
| 2 | "..." | 📎 PRE-EXISTING | `ProgressBar.tsx:140` |
| 3 | "..." | ❌ MISSING | — |

## Gap Findings

### [F01] <title>
- **Severity**: Critical / Medium / Low
- **Type**: bug / gap / inconsistency
- **Where**: file:line
- **What**: ...
- **Fix**: ...
- **Route**: sdd-fix | sdd-feature | direct fix

## Structural Gaps

### [S01] <title>
...
```

For each gap marked `sdd-feature`, also write `docs/input/<slug>-<finding-id>.md`.

---

## Mode B — Dashboard Gap Scan (dashboard mode)

Invoked as: `sdd-audit` or `sdd-audit <category>`

Use `mcp_run` to run the checks below. Only applicable to the em dashboard project
(vanilla JS SPA at `public/`). For React/NestJS or other stacks, use slug mode instead.

### 1. UI Completeness

```bash
# Buttons without matching actions
grep -n "onclick\|window\." public/index.html | grep -v "function\|//"

# Views registered vs view containers
grep -n 'view-' public/js/app.js | head
grep -n 'id="view-' public/index.html
```

Look for:
- API endpoints with no UI control (e.g., has DELETE but no button)
- Actions that exist only in one direction (e.g., "Clear" but no "Re-build")
- Dead references (old `setMode()` calls, broken `router.navigate` paths)
- Inconsistent patterns (some features use router, others use legacy `setMode`)

### 2. Skill/Command Parity

```bash
# Skills without commands (Claude)
for f in .claude/skills/*/SKILL.md; do
  name=$(basename "$(dirname "$f")")
  [ -f ".claude/commands/$name.md" ] || echo "MISSING cmd: $name"
done

# Cross-agent parity
diff <(ls .claude/commands/ | sort) <(ls .gemini/commands/ | sort)

# Model fields correct per agent
grep -rh "^model:" .gemini/skills/ | sort | uniq -c
grep -rh "^model:" .opencode/skills/ | sort | uniq -c
```

### 3. API Consistency

```bash
# All endpoints (em dashboard — vanilla JS)
grep -hnoP '(router|app)\.(get|post|put|delete)\s*\("([^"]+)"' server/internal/routes/*.js server/index.js

# Endpoints referenced in FE but not in BE (or vice versa)
grep -rh "fetch.*api/" public/js/*.js | grep -oP '/api/[a-z/-]+' | sort -u
```

### 4. Docs & Help Accuracy

```bash
# Skills referenced in help/CLI mirror vs actual skills
grep -oP 'sdd-[a-z-]+' public/index.html | sort -u
ls .claude/commands/ | sed 's/.md$//' | sort

# RAG-indexed docs that reference outdated skill lists
grep -rl "sdd-" docs/ | head
```

### 5. Data Consistency

```bash
# Specs with tasks.md but not imported
for dir in specs/*/; do
  slug=$(basename "$dir"); [ -f "$dir/tasks.md" ] || continue
  count=$(sqlite3 .em-sdd/data/lifecycle.db "SELECT COUNT(*) FROM sdd_tasks WHERE feature_slug='$slug';" 2>/dev/null)
  [ "$count" = "0" ] && echo "NOT IMPORTED: $slug"
done

# DB features not matching any spec dir
sqlite3 .em-sdd/data/lifecycle.db "SELECT DISTINCT feature_slug FROM sdd_tasks;" 2>/dev/null | while read slug; do
  [ -d "specs/$slug" ] || echo "ORPHAN IN DB: $slug"
done
```

### 6. Config & Gitignore

```bash
git ls-files --others --ignored --exclude-standard | head
git ls-files | grep -iE "\.env|secret|credential|token" | head
```

## Output (dashboard mode)

Save findings to `docs/input/audit-{date}.md`:

```markdown
# Dashboard Audit — {DATE}

## Summary
- Issues found: N
- By severity: N critical, N medium, N low
- By category: N UI, N skills, N API, N docs, N data, N config

## Findings

### [Category]: [Issue title]
- **Severity**: Critical / Medium / Low
- **Where**: file:line or component
- **What**: description of the gap
- **Fix**: suggested fix (one sentence)
- **Feature?**: Yes → capture as `docs/input/<slug>.md` for /sdd-feature | No → direct fix
```

For each finding marked "Feature? Yes", also write a `docs/input/<slug>.md` idea file.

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

