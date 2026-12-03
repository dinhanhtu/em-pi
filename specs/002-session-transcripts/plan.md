---
artifact: plan
feature: 002-session-transcripts
feat_code: STR
status: draft
spec_version: 1
created: 2026-12-03
updated: 2026-12-03
pipeline_version: 1.0.10
model: anthropic/claude-sonnet-5-5
---
# Implementation Plan: omp session transcripts and project labels

**Branch**: `main` (em-pi) | **Date**: 2026-12-03 | **Spec**: `specs/002-session-transcripts/spec.md`

## Summary

Add `mobile/sessions.ts` (list, backward paged read, render), route it under `/api/sessions`, add a Sessions tab and transcript view to the dashboard, and label panes with their project via the omp process's working directory.

## Technical Context

**Language/Version**: TypeScript on Bun. **Primary Dependencies**: none new. **Storage**: reads `~/.omp/agent/sessions` (`OMP_SESSIONS_DIR` overrides). **Testing**: `bun test` with generated JSONL fixtures. **Target Platform**: Linux host, phone browser. **Constraints**: files at most 200 lines; sessions reach 150 MB so nothing may read a whole file; token required.

## Design decisions

| Decision | Choice | Why |
|---|---|---|
| Paging | Read backward from a byte cursor in 1 MB chunks (doubling up to 32 MB for a long line); cursor is the byte offset of the first complete line returned | Tail pages stay fast on 150 MB files and the order is newest-first for a phone. |
| List | stat + first line only | Avoids reading content. |
| Pane to session | `/proc/<omp pid>/fd` link to a `.jsonl` under the sessions dir, else newest with equal header `cwd` | Exact when omp holds the file open (3 of 7 omp processes did); otherwise best effort. |
| Project label | `basename(readlink /proc/<omp pid>/cwd)`, else pane path | nvim's cwd can differ from omp's. |
| Thinking blocks | Omitted | Long, rarely useful on a phone. |

## Project Structure

```text
mobile/sessions.ts      list, readPage, render, paneSession
mobile/session-routes.ts  /api/sessions, /api/sessions/:id, /api/panes/:id/session
mobile/detect.ts        targets carry ompPid
mobile/screen.ts        getScreen returns project, target label
mobile/public/sessions.js  Sessions tab + transcript view
```

Data model: none (reads existing files).

Contracts: see contracts

## Reuse Table

| Existing element | Reused for |
|---|---|
| `mobile/proctree.ts` `ProcessTree.findOmpDescendant` | Finding the omp pid of a pane |
| `mobile/auth.ts` `requireWrite` | Token-required gate for secret data |
| `mobile/routes.ts` dispatch and `mobile/public` tab shell | New routes and tab |
