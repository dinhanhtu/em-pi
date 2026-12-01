---
name: ws-sync
description: Re-index changed files into the RAG knowledge base
---

Current git status (to identify changed files):
!`git status --short`

Re-index changed files so agents retrieve updated context:

```bash
em index --changed
```

It prints how many files and chunks were indexed. Then confirm which files were covered and, before starting
implementation work, check one of them is findable: `em search "<keywords from a changed doc>"` (needs the dashboard: `em start`) or the
`search_project` MCP tool.

If `em` is unavailable, the project-hub MCP tool `index_project({ changed: true })` does the same.
