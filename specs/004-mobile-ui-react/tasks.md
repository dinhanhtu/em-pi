---
artifact: tasks
feature: 004-mobile-ui-react
feat_code: UIX
status: draft
spec_version: 1
created: 2026-12-03
updated: 2026-12-03
pipeline_version: 1.0.10
model: anthropic/claude-sonnet-5-5
---
# Tasks: Mobile dashboard UI rewrite (React)

**Input**: `specs/004-mobile-ui-react/`

## Phase 1: Setup

- [x] EPI-UIX-INFRA-001 Vite + React + TS scaffold in `mobile/web`, dist served by Bun, typecheck scripts (~10m, ~10k tok, human ~1h)

## Phase 2: Backend

- [x] EPI-UIX-BE-001 [US1] `mobile/status.ts`, snapshot `status`/`lastChange`/`lastPrompt` (~12m, ~14k tok, human ~2h) [CT:EPI-UIX-CT-001]
- [x] EPI-UIX-BE-002 [US2] colour screen via `capture-pane -e` (~6m, ~6k tok, human ~1h) [CT:EPI-UIX-CT-001]

## Phase 3: UI

- [x] EPI-UIX-FE-001 [US4] theme, bottom nav, router, polling hook (~12m, ~14k tok, human ~2h)
- [x] EPI-UIX-FE-002 [US1] pane list with status, last prompt, sort, agent filter (~12m, ~14k tok, human ~2h) [CT:EPI-UIX-CT-001]
- [x] EPI-UIX-FE-003 [US2] pane view: ANSI screen, follow/latest, pinned keys and composer (~15m, ~16k tok, human ~3h) [CT:EPI-UIX-CT-001]
- [x] EPI-UIX-FE-004 [US3] sessions list with agent chips and search, transcript view, tasks view, push button (~15m, ~16k tok, human ~3h)

## Phase 4: Polish

- [x] EPI-UIX-QA-001 Tests for status, ANSI, sort/filter (~10m, ~10k tok, human ~2h)
- [x] EPI-UIX-QA-002 Browser check at 390x844, ws-ui-review findings fixed (~12m, ~12k tok, human ~2h)
- [x] EPI-UIX-DOC-001 README and justfile build recipe (~5m, ~5k tok, human ~30m)

## Reuse Table

Reuse Table: see plan.md.
