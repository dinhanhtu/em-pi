---
name: sdd-audit
description: Scan dashboard UI, APIs, skills, docs, and config for gaps, inconsistencies, missing features, and dead references
tags: [sdd, audit, quality, consistency]
---

# SDD Audit — Find Gaps, Inconsistencies & Missing Features

Perform a comprehensive audit of the project for gaps between what exists and what should exist. Scans across layers: UI, API, skills/commands, docs/help, config, and data.

## Instructions

1. Use `search_project` for existing context and prior audit findings
2. Use `mcp_run` to run the checks below

## Scope

$ARGUMENTS

If empty: full audit across all categories. If a category is specified (e.g., `ui`, `skills`, `api`, `docs`), run only that section.

## Audit Categories

### 1. UI Completeness

Check the dashboard for missing or inconsistent features:
```bash
# Buttons without matching actions
grep -n "onclick\|window\." public/index.html | grep -v "function\|//"

# Views registered vs view containers
grep -n 'view-' public/js/app.js | head
grep -n 'id="view-' public/index.html

# Features with API but no UI control
# (compare API endpoints vs onclick handlers)
```

Look for:
- API endpoints with no UI control (e.g., has DELETE but no button)
- Actions that exist only in one direction (e.g., "Clear" but no "Re-build")
- Dead references (old `setMode()` calls, broken `router.navigate` paths)
- Inconsistent patterns (some features use router, others use legacy `setMode`)

### 2. Skill/Command Parity

Check all three agent dirs are in sync:
```bash
# Skills without commands (Claude)
for f in .claude/skills/*.md; do name=$(basename "$f" .md); [ -f ".claude/commands/$name.md" ] || echo "MISSING cmd: $name"; done

# Cross-agent parity
diff <(ls .claude/commands/ | sort) <(ls .gemini/commands/ | sort)

# Model fields correct per agent
grep -rh "^model:" .gemini/skills/ | sort | uniq -c
grep -rh "^model:" .opencode/skills/ | sort | uniq -c
```

### 3. API Consistency

Check API endpoints for gaps:
```bash
# All endpoints
grep -hnoP '(router|app)\.(get|post|put|delete)\s*\("([^"]+)"' server/internal/routes/*.js server/index.js

# CRUD completeness (has GET but no POST? has DELETE but no PUT?)
# Endpoints referenced in FE but not in BE (or vice versa)
grep -rh "fetch.*api/" public/js/*.js | grep -oP '/api/[a-z/-]+' | sort -u
```

### 4. Docs & Help Accuracy

Check if docs match current state:
```bash
# Skills referenced in help/CLI mirror vs actual skills
grep -oP 'sdd-[a-z-]+' public/index.html | sort -u
ls .claude/commands/ | sed 's/.md$//' | sort

# RAG-indexed docs that reference outdated skill lists
grep -rl "sdd-" docs/ | head
```

### 5. Data Consistency

Check specs vs task board vs registry:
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
# Files that should be gitignored but aren't
git ls-files --others --ignored --exclude-standard | head
# Sensitive files tracked
git ls-files | grep -iE "\.env|secret|credential|token" | head
```

## Output

Save findings to `docs/input/audit-{date}.md` with this structure:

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

For each finding marked "Feature? Yes", also write a `docs/input/<slug>.md` idea file so `/sdd-feature` can pick it up.

## Rules

- **Search RAG before auditing** — check for prior audit findings
- Be specific: file paths, line numbers, exact gap description
- Distinguish bugs (broken) from gaps (missing) from inconsistencies (present but wrong)
- Don't fix anything — report only. Suggest whether each finding is a quick fix or a feature
- Group findings by category; sort by severity within each
- If a finding suggests a new feature, write the idea file to `docs/input/`

When finished, report: total findings, breakdown by severity/category, and how many generated idea files for `/sdd-feature`.
