## §1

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

## §2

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

## §3

| Priority | Criteria |
|----------|----------|
| P1 | Core MVP — app cannot launch without this |
| P2 | Important — needed for first real users |
| P3 | Nice-to-have — polish, advanced, or future |

| Size | Human Est | AI Est | AI Tokens | Examples |
|------|-----------|--------|-----------|---------|
| S | < 1 day | ~30 min | ~10k | Simple CRUD, config change, UI tweak |
| M | 1–3 days | ~2 hours | ~60k | New screen, API endpoint with business logic |
| L | 3–7 days | ~6 hours | ~200k | Complex feature, multiple integrated components |
| XL | > 1 week | ~15 hours | ~500k | Major subsystem, data migration, cross-cutting change |

AI estimates based on real project data (average 7-11x human-time multiplier). Include in the backlog for PM capacity planning.
