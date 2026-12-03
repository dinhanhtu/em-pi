---
artifact: tasks
feature: 003-agy-sessions
feat_code: AGY
status: implemented
spec_version: 1
created: 2026-12-03
updated: 2026-12-03
pipeline_version: 1.0.10
model: anthropic/claude-sonnet-4-6
---
# Tasks: agy conversation history

**Input**: `specs/003-agy-sessions/`

## Phase 1: Foundation

- [x] EPI-AGY-BE-001 `mobile/agy-sessions.ts`: DB list (readonly SQLite), findAgyConversation, agySessForCwd, agyCwdForPane (~10m, ~12k tok) [CT:EPI-AGY-CT-001]
- [x] EPI-AGY-BE-002 `mobile/agy-transcript.ts`: renderAgyEntry (all 5 step types, JSON-arg unwrap), parseAgyLine (~8m, ~10k tok) [CT:EPI-AGY-CT-001]
- [x] EPI-AGY-BE-003 `mobile/transcript.ts`: add `lineParser` param to `readPage` (default = omp parser, backward-compat) (~3m, ~4k tok)

## Phase 2: Routes

- [x] EPI-AGY-BE-004 [US1] [US2] `mobile/session-routes.ts`: merged list with agent field + agent filter; agy transcript reads; agy pane→session (~10m, ~12k tok) [CT:EPI-AGY-CT-001]

## Phase 3: Tests

- [x] EPI-AGY-QA-001 [US1] [US2] [US3] `mobile/tests/agy.test.ts`: SQLite fixture + JSONL fixture covering all step types, sub-agent, no-transcript, multi-chunk paging, JSON-encoded-args (~12m, ~14k tok)

## Phase 4: Docs

- [x] EPI-AGY-DOC-001 `specs/003-agy-sessions/contracts/api.md`, `mobile/README.md` agy section (~5m, ~5k tok)

## Phase 5: Stretch

- [ ] EPI-AGY-E2E-001 [US1] [US2] Browser e2e tests for Sessions tab showing agy entries and transcript view paging (~20m, ~20k tok)

## Reuse Table

See plan.md.
