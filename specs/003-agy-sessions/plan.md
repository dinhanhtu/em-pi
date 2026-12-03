---
artifact: plan
feature: 003-agy-sessions
feat_code: AGY
status: implemented
spec_version: 1
created: 2026-12-03
updated: 2026-12-03
pipeline_version: 1.0.10
model: anthropic/claude-sonnet-4-6
---
# Implementation Plan: agy conversation history

**Branch**: `main` (em-pi) | **Date**: 2026-12-03 | **Spec**: `specs/003-agy-sessions/spec.md`

## Summary

Add `mobile/agy-sessions.ts` and `mobile/agy-transcript.ts`; refactor `readPage` in `mobile/transcript.ts` to accept a line-parser parameter; extend `mobile/session-routes.ts` to merge agy into every session and transcript endpoint.

## Technical Context

**Language/Version**: TypeScript on Bun. **New dependencies**: `bun:sqlite` (already in Bun runtime; no install). **Storage**: reads `~/.gemini/antigravity-cli/conversation_summaries.db` (WAL SQLite, read-only) and `brain/<id>/.system_generated/logs/transcript.jsonl`. **Testing**: `bun test` with generated SQLite fixture and JSONL file. **Constraints**: files at most 200 lines; never read a whole transcript; token required.

## Design Decisions

| Decision | Choice | Why |
|---|---|---|
| DB access | `bun:sqlite` with `readonly:true` | No write lock on a live WAL file; already in runtime. |
| Sub-agents | Hidden from list, readable by id | They clutter the list but may need to be inspected. |
| Pager reuse | `readPage` gains a `lineParser` parameter (default = omp parser) | Avoids duplicating the backward-paging algorithm. |
| agy line parser | `parseAgyLine` in `agy-transcript.ts` | Keeps omp and agy parsers in separate files at <200 lines each. |
| Pane→session | Pure `agySessForCwd(sessions, cwd)` + async `agyCwdForPane` | Pure function is unit-testable; async half is I/O-only. |
| Merged list ordering | Sort by `updated` (epoch ms) after merging | Consistent newest-first order across agents. |

## Project Structure

```text
mobile/agy-sessions.ts        list, findAgyConversation, agySessForCwd, agyCwdForPane
mobile/agy-transcript.ts      renderAgyEntry, parseAgyLine (LineParser)
mobile/transcript.ts          readPage gains lineParser: LineParser param (default = omp)
mobile/session-routes.ts      merged /api/sessions, agy /api/sessions/:id, agy pane route
mobile/tests/agy.test.ts      fixtures + 19 tests covering all step types and paging
```

Data model: none (reads existing SQLite and JSONL files)

Contracts: see contracts/api.md

## Reuse Table

| Existing element | Reused for |
|---|---|
| `mobile/transcript.ts` `readPage` | Agy paging with `parseAgyLine` injected |
| `mobile/sessions.ts` `UUID_RE` | UUID validation before any FS access |
| `mobile/proctree.ts` `ProcessTree` | Finding agy process descendant of a pane |
| `mobile/auth.ts` `requireWrite` | Token gate on all new routes |
