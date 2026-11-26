---
name: sdd-project-plan
description: Analyze project documents and generate a prioritized feature backlog with epics
tags: [sdd, project, planning, backlog]
---

# SDD Project Plan — Intake & Feature Backlog

You are performing **project intake** for a large project with many documents. Your job is to analyze all available documents, extract features, organize them into epics, prioritize them, and produce a structured backlog at `specs/features.md`.

## WORKFLOW

### Step 1 — Discover documents

```bash
find docs/input -type f | sort
```

Also check for any existing specs or requirements:
```bash
find . -name "*.md" -path "*/specs/*" | head -20
find . -name "*.md" -path "*/docs/*" | head -20
```

### Step 2 — Search RAG for project context

Use `search_project` with these queries:
- "project requirements features"
- "user stories epics backlog"
- "system architecture overview"
- "business requirements stakeholders"

### Step 3 — Read key documents

Input SRS and requirement docs routinely exceed 1 000 lines. Build or refresh the section map first — deterministic, no model cost, safe to re-run:

```bash
em doc map docs/input
```

This converts every `.docx`, `.pdf`, `.pptx` and `.xlsx` to a sibling `.md` (hand-written siblings are adopted, never overwritten) and writes `docs/input/_map.md`.

Read `_map.md`. It lists every section of every document with its exact line range. For backlog generation, the section titles are usually enough to identify candidate features — read ranges only when a title is ambiguous:

```bash
head -n <end> <file> | tail -n +<start>
```

### Step 4 — Generate the project plan

Perform the analysis yourself (there is no `em` command for this — the agent is the analyzer):

Analyze ALL documents and produce a `specs/features.json` and `specs/features.md` using this structure:

Read `references/plan-formats.md` §1 for the exact `specs/features.json` schema (project{name,summary,totalFeatures,p1Count,p2Count,p3Count}, epics[]{id,name,description,features[]{id,slug,name,description,priority,complexity,epicId,status,notes}}).

### Step 5 — Verify output

```bash
cat specs/features.md
```

Check that:
- All features have unique slugs
- Priorities are sensible (P1 = true MVP, not everything)
- Complexity estimates are realistic

### Step 6 — Report summary

Print a formatted table:

Read `references/plan-formats.md` §2 for the exact printout (📦 PROJECT / 📊 BACKLOG SUMMARY / 🗂️ EPICS / ✅ Next steps).

## PRIORITY & COMPLEXITY GUIDELINES

P1 = core MVP, P2 = needed for first real users, P3 = nice-to-have. Complexity S/M/L/XL. Read `references/plan-formats.md` §3 for the full criteria and the Human/AI/token estimate table before assigning either.
