---
name: sdd-index
description: Index project files into the RAG vector database for semantic search. Handles full re-index and selective (changed-files) indexing. Deduplicates automatically — safe to re-run without creating duplicate entries. Use when adding new docs, after writing specs, or when search_project returns stale/missing results.
---

# SDD Index — RAG Indexing

Index project documents into the LanceDB vector store so `search_project` returns relevant context. Safe to re-run — existing entries are deleted-by-path before re-insertion (no duplicates).

## When to use

- After writing or updating files in `docs/input/`, `specs/`, or `.em-sdd/docs/`
- Before starting implementation (ensures agents have fresh context)
- When `search_project` returns stale or missing results
- After bulk-adding documents (PRDs, wireframes, notes)

## What indexing produces

Documents are split into sections (by heading) and embedded per section, not per file. Each indexed entry is identified by its path and line range: `path#Lstart-end`. When you call `search_project`, results are returned as `path:start-end` with the section title and a real excerpt. Re-indexing replaces all previous chunks by path — no duplicates.

## Indexing methods

### 1. Full project index (recommended for first-time or stale DB)

```
index_project({})
```

Scans `docs/`, `specs/`, `.specify/`, `.em-sdd/docs/`. Formats: `.md`, `.docx`, `.pdf`, `.pptx`, `.xlsx`, `.png`, `.jpg`. Non-markdown docs are auto-converted to `.md` siblings; manual `convert_office` only for ad-hoc reads.

### 2. Selective index (changed files only)

```
index_project({ changed: true })
```

### 3. CLI fallback

```bash
em index            # full index
em index --changed  # changed files only
```

### 4. Via ai-hub MCP tools (fallback — codebase indexing only)

Only if project-hub is unavailable; indexes ai-hub's separate semantic code search (not the RAG behind `search_project`): `mcp__ai-hub__index_project({path})`, `mcp__ai-hub__index_files({projectPath, files})`. Details: `references/index-details.md` §1.

## Deduplication guarantee

delete-by-path before insert on every `indexDocument` call (`core/rag.js`) — re-index is idempotent. Caveat: renaming a file orphans the old path's entry; run a full index to clean up. SQL + details: `references/index-details.md` §2.

## Workflow integration

```
1. Write docs      →  docs/input/<slug>.md
2. Doc map         →  em doc map docs/input/<slug>
3. Index           →  index_project({}) or index_project({ changed: true })
4. Verify          →  search_project({query: "your topic"})
5. Plan/Implement  →  /sdd-feature or /sdd-implement
```

## Verification

```
search_project({ query: "<keywords from your new doc>" })
```

If empty/irrelevant: check dashboard running (`em start`), file is in an indexed dir, >10 chars content, embedding dim 384 (MiniLM). Details: `references/index-details.md` §3.

## Key files

Core: `core/rag.js` (LanceDB store), `core/indexer.js` (scanner/extraction), `.em-sdd/capsule/rag/` (data dir). Full table with line refs: `references/index-details.md` §4.
