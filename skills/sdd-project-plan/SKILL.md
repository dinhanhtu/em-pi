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

**specs/features.json**:
```json
{
  "project": {
    "name": "<inferred project name>",
    "summary": "<2-3 sentence overview>",
    "totalFeatures": 0,
    "p1Count": 0,
    "p2Count": 0,
    "p3Count": 0
  },
  "epics": [
    {
      "id": "EPIC-01",
      "name": "<Epic Name>",
      "description": "<what this covers>",
      "features": [
        {
          "id": "FEAT-001",
          "slug": "feature-slug",
          "name": "<Feature Name>",
          "description": "<one sentence>",
          "priority": "P1",
          "complexity": "M",
          "epicId": "EPIC-01",
          "status": "not-started",
          "notes": ""
        }
      ]
    }
  ]
}
```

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

```
📦 PROJECT: <name>
   <summary>

📊 BACKLOG SUMMARY
   Total features: N
   P1 (must-have): N
   P2 (important): N
   P3 (nice-to-have): N

🗂️  EPICS
   EPIC-01: <name> (N features)
   EPIC-02: <name> (N features)
   ...

✅ Next steps:
   - Run /sdd-specify <feature-slug> to start a feature
   - Open the dashboard (port depends on active project)
   - View full backlog: specs/features.md
```

## PRIORITY GUIDELINES

| Priority | Criteria |
|----------|----------|
| P1 | Core MVP — app cannot launch without this |
| P2 | Important — needed for first real users |
| P3 | Nice-to-have — polish, advanced, or future |

## COMPLEXITY GUIDELINES

| Size | Human Est | AI Est | AI Tokens | Examples |
|------|-----------|--------|-----------|---------|
| S | < 1 day | ~30 min | ~10k | Simple CRUD, config change, UI tweak |
| M | 1–3 days | ~2 hours | ~60k | New screen, API endpoint with business logic |
| L | 3–7 days | ~6 hours | ~200k | Complex feature, multiple integrated components |
| XL | > 1 week | ~15 hours | ~500k | Major subsystem, data migration, cross-cutting change |

AI estimates based on real project data (average 7-11x human-time multiplier). Include in the backlog for PM capacity planning.
