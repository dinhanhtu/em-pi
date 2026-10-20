# SDD Migrate — Mode A Artifact Format Reference

## Source shape classification

| Source shape | Signals | Emit |
|---|---|---|
| **Project backlog / roadmap** | many features, epics, priorities, a feature list | `specs/features.json` + `specs/features.md` |
| **Single feature / PRD / user-story doc** | one cohesive feature, requirements, acceptance criteria | `specs/{slug}/spec.md` (+ backlog entry) |
| **Plan / design doc** | architecture, tech choices, phases for one feature | `specs/{slug}/plan.md` (+ spec if missing) |
| **Flat task list / issue export** | checkboxes, tickets, "TODO" items | group into features → backlog, or `specs/{slug}/tasks.md` if one feature |

Mixed artifacts produce more than one of the above. When unsure which, state your reading and ask.

## Field synonym mapping

Be generous about synonyms when mapping source fields to SDD fields:

- **priority**: `P0/critical/must` → `P1`; `should/important` → `P2`; `could/nice-to-have/later` → `P3`.
- **complexity/estimate**: story points or size words → `S` (<1d) / `M` (1–3d) / `L` (3–7d) / `XL` (>1wk).
- **status**: `done/closed/shipped` → `done`; `wip/doing/in review` → `in-progress`; everything else → `not-started`.
- **fields**: a ticket's title → feature/story name; description/body → description; comments/labels → `notes`.

## `specs/features.json` format

Machine source of truth:

```json
{
  "project": { "name": "...", "summary": "...", "totalFeatures": 0, "p1Count": 0, "p2Count": 0, "p3Count": 0 },
  "epics": [
    { "id": "EPIC-01", "name": "...", "description": "...",
      "features": [
        { "id": "FEAT-001", "slug": "feature-slug", "name": "...", "description": "one sentence",
          "priority": "P1", "complexity": "M", "epicId": "EPIC-01", "status": "not-started", "notes": "" }
      ] }
  ]
}
```

## `specs/features.md` format

Human view — match this layout exactly (the dashboard and `/sdd-specify` parse it):

```markdown
# Feature Backlog: <Project Name>

> <summary>

**Generated:** <YYYY-MM-DD>  
**Total Features:** N (P1: x, P2: y, P3: z)

---

## EPIC-01: <Epic Name>

<epic description>

| ID | Feature | Priority | Complexity | Status |
|---|---|---|---|---|
| FEAT-001 | [<Name>](specs/<slug>/) | P1 | M | ✅ done |

### FEAT-001: <Name>

**Slug:** `<slug>`  
**Priority:** P1 · **Complexity:** M  
**Status:** done  

<one-sentence description>

> **Notes:** <notes, or omit the line if none>
```
Status emoji: `done` → ✅, `in-progress` → 🔄, `not-started` → ⬜.

## Per-feature `specs/{slug}/spec.md`

Only generate when the source carries enough detail (requirements, acceptance criteria, user flows)
for a real spec. Follow `spec-template.md`: User Stories with priorities + Given/When/Then scenarios,
`{PROJ}-{FEAT}-FR-NNN` requirements, Key Entities, Edge Cases, Success Criteria, Assumptions.

If the source only gives a title + one line, create the backlog entry **only** and leave spec
generation to `/sdd-specify`.

## Mode A report template

```
📥 MIGRATED: <source> → SDD format

   Source shape: <backlog | feature | plan | task-list | mixed>
   PROJ: <code>

📊 RESULT
   Epics:    N
   Features: N  (P1: x · P2: y · P3: z)   [+A new, ~U updated]
   Specs scaffolded: <slugs or "none — run /sdd-specify">
   NEEDS CLARIFICATION: <count> (see inline tags)

✅ Next steps:
   - Review specs/features.md
   - /sdd-specify <slug>   — flesh out a feature into a full spec
   - Import to dashboard:  POST /api/project/import (or the dashboard UI)
```
