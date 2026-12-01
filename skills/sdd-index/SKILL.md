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

## Indexing

```bash
em index            # full: docs/, specs/, .specify/, .em-sdd/docs/
em index --changed  # only files changed since the last run (git status)
em index --graph    # also extract a knowledge graph in this run
```

Formats: `.md`, `.docx`, `.pdf`, `.pptx`, `.xlsx`, `.png`, `.jpg`. Non-markdown docs are auto-converted to `.md`
siblings. The command prints `Indexed N files as M chunks.` For very large projects (>100k chunks) use
`em lance-index`. If `em` is unavailable, the project-hub MCP tool `index_project({})` /
`index_project({ changed: true })` does the same. ai-hub's `index_project`/`index_files` feed a separate code
search, not this RAG (`references/index-details.md` §1).

## Deduplication guarantee

delete-by-path before insert on every `indexDocument` call (`core/rag.js`) — re-index is idempotent. Caveat: renaming a file orphans the old path's entry; run a full index to clean up. SQL + details: `references/index-details.md` §2.

## Workflow integration

```
1. Write docs      →  docs/input/<slug>.md
2. Doc map         →  em doc map docs/input/<slug>
3. Index           →  em index  (or em index --changed)
4. Verify          →  em search "your topic"  (needs em start)
5. Plan/Implement  →  /sdd-feature or /sdd-implement
```

## Verification

```bash
em search "<keywords from your new doc>"      # -n N for more results, --json for raw output
```

`em search` queries the running dashboard server: if it prints `em server does not appear to be running`, run
`em start` first, or use the `search_project({ query })` MCP tool instead.

If empty/irrelevant: check dashboard running (`em start`), file is in an indexed dir, >10 chars content, embedding dim 384 (MiniLM). Details: `references/index-details.md` §3.

## Key files

Core: `core/rag.js` (LanceDB store), `core/indexer.js` (scanner/extraction), `.em-sdd/capsule/rag/` (data dir). Full table with line refs: `references/index-details.md` §4.
