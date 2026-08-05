---
name: sdd-import
description: Import tasks from a tasks.md file into the project's task board (lifecycle.db). Use when a feature's task breakdown is ready to be tracked and implemented.
---

# SDD Import — Task Board Integration

Use this skill to import a feature's task checklist into the central database for tracking and autonomous implementation.

## Instructions

1. **Verify `tasks.md` exists**: Use `mcp_run` to check `ls specs/{feature-slug}/tasks.md`.
2. **Run the import**: Use the `import_tasks` tool (project-hub MCP server):

```
import_tasks({ slug: "{feature-slug}" })
```

> **Fallback** (if MCP tool unavailable): `em import-tasks {feature-slug}`

## What it does
- Parses `specs/{feature-slug}/tasks.md`.
- Extracts task IDs, phases, stories, descriptions, and file paths.
- Populates the `sdd_tasks` table in `lifecycle.db`.
- Enables the feature to be implemented via `/sdd-implement` or the War Room.

## Validation
After importing, verify the status using the `list_tasks` tool (project-hub MCP):

```
list_tasks({ slug: "{feature-slug}" })
```

Confirm that the feature slug appears with the correct number of `todo` tasks.

▶ Next: `/sdd-implement <slug>`  (or the War Room for role-based runs)
