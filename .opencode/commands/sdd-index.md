---
name: sdd-index
description: Index project files into the RAG vector database for semantic search. Handles full re-index and selective (changed-files) indexing. Deduplicates automatically — safe to re-run without creating duplicate entries. Use when adding new docs, after writing specs, or when search_project returns stale/missing results.
license: MIT
compatibility: opencode
metadata:
  audience: agents
  workflow: sdd
---

# SDD Index — RAG Indexing

Index project documents into the LanceDB vector store so `search_project` returns relevant context. Safe to re-run — existing entries are deleted-by-path before re-insertion (no duplicates).

## When to use

- After writing or updating files in `docs/input/`, `specs/`, or `.ai-workspace/docs/`
- Before starting implementation (ensures agents have fresh context)
- When `search_project` returns stale or missing results
- After bulk-adding documents (PRDs, wireframes, notes)

## Indexing methods

### 1. Full project index (recommended for first-time or stale DB)

Use the `index_project` tool on the **project-hub** MCP server:

```
index_project({})
```

Scans and indexes all documents in:
- `docs/` (input docs, PRDs, notes)
- `specs/` (feature specs, plans, tasks)
- `.specify/` (constitution, memory)
- `.ai-workspace/docs/` (workspace docs)

Supported formats: `.md`, `.docx`, `.pdf`, `.pptx`, `.xlsx`, `.png`, `.jpg`

For non-markdown docs (PDF/DOCX/PPTX/XLSX), the indexer uses the `convert_office` MCP tool (project-hub) internally. If indexing manually, convert first:
```
convert_office({ path: "docs/input/file.pdf" })
```

### 2. Selective index (changed files only)

```
index_project({ changed: true })
```

Indexes only files changed since the last commit (uses `git diff --name-only HEAD` internally).

### 3. CLI fallback

If MCP tools are unavailable, use the CLI directly:

```bash
aiw index            # full index
aiw index --changed  # changed files only
```

### 4. Via ai-hub MCP tools (fallback — codebase indexing only)

Only use these if project-hub is unavailable. They index into ai-hub's semantic code search, which is separate from the project RAG used by `search_project`:

- `mcp__ai-hub__index_project({path: "/path/to/project"})` — full codebase index
- `mcp__ai-hub__index_files({projectPath: "/path", files: ["file1.js", ...]})` — specific files

## Deduplication guarantee

The RAG engine (`core/rag.js`) performs **delete-by-path before insert** on every `indexDocument` call:

```
DELETE FROM table WHERE path = '<file_path>'
INSERT INTO table (text, vector, filename, path, ...)
```

This means:
- Re-indexing the same file replaces the old entry (no duplicates)
- Renaming a file leaves the old path's entry orphaned — run full index to clean up
- Full re-index is always safe and idempotent

## Workflow integration

```
1. Write docs      →  docs/input/<slug>.md
2. Index           →  index_project({}) or index_project({ changed: true })
3. Verify          →  search_project({query: "your topic"})
4. Plan/Implement  →  /sdd-feature or /sdd-implement
```

## Verification

After indexing, confirm the content is retrievable:

```
search_project({ query: "<keywords from your new doc>" })
```

If results are empty or irrelevant:
- Check the dashboard is running (start it with `aiw start` if needed)
- Verify the file is in an indexed directory
- Ensure the file has >10 characters of content
- Check embedding dimension matches (384-dim MiniLM expected)

## Key files

| Path | Purpose |
|------|---------|
| `core/rag.js` | LanceDB vector store (dedup logic at line 56) |
| `core/indexer.js` | Document scanner + text extraction |
| `bin/ai-workspace.js` | CLI `index` command (line 264) |
| `server/index.js` | File watcher auto-index (line 474) |
| `.ai-workspace/capsule/rag/` | LanceDB data directory |
