---
artifact: tasks
feature: 002-session-transcripts
feat_code: STR
status: draft
spec_version: 1
created: 2026-12-03
updated: 2026-12-03
pipeline_version: 1.0.10
model: anthropic/claude-sonnet-5-5
---
# Tasks: omp session transcripts and project labels

**Input**: `specs/002-session-transcripts/`

## Phase 1: Foundation

- [x] EPI-STR-BE-001 `mobile/sessions.ts`: list (stat + header), backward paged reader with cursor, entry renderer (~15m, ~16k tok, human ~3h) [CT:EPI-STR-CT-001]
- [x] EPI-STR-BE-002 `mobile/detect.ts` ompPid + `mobile/sessions.ts` pane-to-session and omp cwd via /proc (~10m, ~12k tok, human ~2h)

## Phase 2: User Story 1 - project label (P1)

- [x] EPI-STR-BE-003 [US1] `getScreen` returns `project` and `label` (~6m, ~8k tok, human ~1h) [CT:EPI-STR-CT-001]
- [x] EPI-STR-FE-001 [US1] pane header shows project + label (~6m, ~8k tok, human ~1h)

## Phase 3: User Stories 2-4 - sessions

- [x] EPI-STR-BE-004 [US2] [US3] [US4] `mobile/session-routes.ts` and wiring (~10m, ~12k tok, human ~2h) [CT:EPI-STR-CT-001]
- [x] EPI-STR-FE-002 [US2] [US3] [US4] `public/sessions.js`, Sessions tab, transcript view, Transcript button (~15m, ~16k tok, human ~3h) [CT:EPI-STR-CT-001]

## Phase 4: Polish

- [x] EPI-STR-QA-001 Bun tests: paging without gaps or duplicates, truncation, corrupt line, id validation, token gate (~12m, ~14k tok, human ~2h)
- [x] EPI-STR-QA-002 Smoke against real sessions incl. the 150 MB file; browser check (~8m, ~8k tok, human ~1h)
- [x] EPI-STR-DOC-001 README section (~5m, ~5k tok, human ~30m)

## Reuse Table

Reuse Table: see plan.md.
