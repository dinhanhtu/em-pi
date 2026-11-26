# SDD Index — Reference Details

## §1 — ai-hub MCP fallback

Only use these if project-hub is unavailable. They index into ai-hub's semantic code search, which is separate from the project RAG used by `search_project`:

- `mcp__ai-hub__index_project({path: "/path/to/project"})` — full codebase index
- `mcp__ai-hub__index_files({projectPath: "/path", files: ["file1.js", ...]})` — specific files

## §2 — Deduplication guarantee

The RAG engine (`core/rag.js`) performs **delete-by-path before insert** on every `indexDocument` call:

```
DELETE FROM table WHERE path = '<file_path>'
INSERT INTO table (text, vector, filename, path, ...)
```

This means:
- Re-indexing the same file replaces the old entry (no duplicates)
- Renaming a file leaves the old path's entry orphaned — run full index to clean up
- Full re-index is always safe and idempotent

## §3 — Verification troubleshooting

If results are empty or irrelevant:
- Check the dashboard is running (start it with `em start` if needed)
- Verify the file is in an indexed directory
- Ensure the file has >10 characters of content
- Check embedding dimension matches (384-dim MiniLM expected)

## §4 — Key files

| Path | Purpose |
|------|---------|
| `core/rag.js` | LanceDB vector store (dedup logic at line 56) |
| `core/indexer.js` | Document scanner + text extraction |
| `bin/ai-workspace.js` | CLI `index` command (line 264) |
| `server/index.js` | File watcher auto-index (line 474) |
| `.em-sdd/capsule/rag/` | LanceDB data directory |
