---
name: sdd-import
description: Import tasks from a tasks.md file into the project's task board (lifecycle.db). Use when a feature's task breakdown is ready to be tracked and implemented.
---

# SDD Import — Task Board Integration

Import a feature's task checklist into the central database for tracking and autonomous implementation.

```bash
em import-tasks <feature-slug>
em tasks -f <feature-slug> -s all      # verify
```

`em import-tasks` parses `specs/<slug>/tasks.md` (task IDs, phases, stories, descriptions, file paths) and
upserts into the `sdd_tasks` table in `lifecycle.db`; tasks already marked done are preserved. A missing
`tasks.md` is an error. Verify with `em tasks`: the slug must appear with the expected number of `todo` tasks.

If `em` is unavailable, the project-hub MCP tools `import_tasks({ slug })` and `list_tasks({ slug })` do the same.

▶ Next: `/sdd-implement <slug>`  (or the War Room for role-based runs)
