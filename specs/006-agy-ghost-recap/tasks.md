---
artifact: tasks
feature: 006-agy-ghost-recap
feat_code: AGGR
status: draft
spec_version: 1
created: 2026-12-23
updated: 2026-12-23
pipeline_version: 1.0.10
model: gemini-helium-medium
---
# Tasks: Ghost text and session recap for agy panes

**Feature**: `006-agy-ghost-recap`
**Feature Code**: `AGGR`
**Spec**: `specs/006-agy-ghost-recap/spec.md`
**Plan**: `specs/006-agy-ghost-recap/plan.md`

## Reuse Table

| Existing module / symbol | Reused for |
|---|---|
| `mobile/agy-transcript.ts` (`renderAgyEntry`) | Parsing `transcript.jsonl` user/assistant turns |
| `mobile/agy-sessions.ts` (`transcriptPath`) | Resolving `agy` transcript paths |
| `mobile/pane-session.ts` (`sessionForPane`) | Mapping an `agy` pane to its active transcript file |
| `mobile/ghost-routes.ts` (`GET /api/panes/:id/ghost`) | Serving `ghost` and `recap` through the existing authenticated endpoint |
| `mobile/snapshot.ts` (`paneGhost`, `buildSnapshot`) | Surfacing `p.ghost` to phone UI, TUI, and autopilot |
| `mobile/autopilot-suggest.ts` (`decideSuggestion`) | Guarding generated `agy` ghost replies |
| `mobile/tui/suggest.ts` (`paneSuggestion`) | Consuming `p.ghost` in the TUI unchanged |

## Phase 1: Core Module (`mobile/agy-hints.ts`)

- [x] EPI-AGGR-BE-001 [US1] [US2] [TC:TC-004,TC-006,TC-009] Create `mobile/agy-hints.ts` with `LocalHintConfig` (`EM_PI_AGY_GHOST`, `EM_PI_AGY_LLM_URL`, `EM_PI_AGY_LLM_MODEL`, `EM_PI_AGY_LLM_TIMEOUT_MS`, `EM_PI_AGY_LLM_BACKOFF_MS`) and a bounded tail reader (last 32 KB, skipping partial first line) reusing `renderAgyEntry` from `mobile/agy-transcript.ts` (extract last user/assistant turns, cap text).
- [x] EPI-AGGR-BE-002 [US1] [US2] [TC:TC-001,TC-007] Implement local Ollama `/api/generate` (JSON format, `stream: false`, `AbortSignal.timeout`) client in `mobile/agy-hints.ts` returning normalized `{ recap, ghost }` (recap trimmed ≤ 240 chars, ghost trimmed single reply) with fallback off and fail-open error handling.
- [x] EPI-AGGR-BE-003 [US1] [US2] [TC:TC-002,TC-003,TC-007,TC-008] Add per-pane in-memory cache (`${sessionId}:${size}:${mtimeMs}`), single-flight guard (max 1 in-flight LLM call per pane), failure backoff (`failedUntil`), stale-result discard (re-check busy state and transcript key before storing), and `prune(activePaneIds)` helper in `mobile/agy-hints.ts`.

## Phase 2: Route & Snapshot Integration

- [x] EPI-AGGR-BE-004 [US1] [US2] [CT:EPI-AGGR-CT-001] [TC:TC-001,TC-003,TC-004,TC-010,TC-011] Update `mobile/ghost-routes.ts` so `r.agent === "agy"` resolves the transcript via `sessionForPane` (including rex `rx:` and nested targets without needing a tmux cursor), returns cached `{ ok: true, ghost, recap }`, and queues background refresh when idle and uncached. Preserve `401` auth and `omp`/`claude` paths unchanged.
- [x] EPI-AGGR-BE-005 [US1] [CT:EPI-AGGR-CT-001] [TC:TC-001,TC-002,TC-003,TC-004] Update `mobile/snapshot.ts` (`paneGhost` and `buildSnapshot`) so idle `agy` panes with a resolved transcript return cached `ghost` from `agyHints` (non-blocking) and prune closed panes on refresh.

## Phase 3: Tests & Verification

- [x] EPI-AGGR-QA-001 [US1] [US2] [US3] [TC:TC-001,TC-002,TC-003,TC-004,TC-005,TC-006,TC-007,TC-008,TC-009] Create `mobile/tests/agy-hints.test.ts` covering cache hits, busy skip, `EM_PI_AGY_GHOST=0`, missing transcript, bounded multi-MB tail read, timeout/malformed JSON backoff, stale in-flight discard, recap clipping, and `decideSuggestion` safety compatibility.
- [x] EPI-AGGR-QA-002 [US1] [CT:EPI-AGGR-CT-001] [TC:TC-001,TC-003,TC-004,TC-010,TC-011] Add route tests in `mobile/tests/ghost-routes.test.ts` covering `GET /api/panes/:id/ghost` for `agy` (idle, busy, disabled, unauthenticated `401`, rex/nested pane).

## Phase 4: Recap UI Surface (Blocked on Clarification)

- [x] EPI-AGGR-FE-001 [US2] [TC:TC-001] Surface `recap` in phone dashboard (`PaneView.tsx` `.recap-bar`) and TUI (`mobile/tui/render.ts` `recapRows`).
