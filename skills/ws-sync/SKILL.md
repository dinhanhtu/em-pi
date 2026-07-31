---
name: ws-sync
description: Re-index changed files into the RAG knowledge base
---

Current git status (to identify changed files):
!`git status --short`

Files changed since last commit:
!`git diff --name-only HEAD 2>/dev/null`

Use the `index_project` tool (project-hub MCP server) to re-index changed files into the RAG vector database so agents can retrieve updated context:

```
index_project({ changed: true })
```

> **Fallback** (if MCP tool unavailable): `em index --changed`

After indexing, confirm which files were indexed and remind me to search them with `search_project` (via the project-hub MCP tool) before starting implementation work.
