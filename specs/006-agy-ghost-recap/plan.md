---
artifact: plan
feature: 006-agy-ghost-recap
feat_code: AGGR
status: draft
spec_version: 1
created: 2026-12-23
updated: 2026-12-23
pipeline_version: 1.0.10
model: gemini-helium-medium
---
# Implementation Plan: Ghost text and session recap for agy panes

**Feature Code**: `AGGR`
**Spec**: `specs/006-agy-ghost-recap/spec.md`
**Created**: 2026-12-23
**Status**: Draft

## Summary

Add transcript-based **ghost text** (suggested next reply) and **recap** (short 1–2 line summary of the finished turn) for idle `agy` panes via a new local-LLM module (`mobile/agy-hints.ts`). It calls Ollama / llama.cpp locally (fallback off — never cloud), runs asynchronously on idle transitions, caches results per `(sessionId, size, mtimeMs)` with negative backoff on failures, and wires into existing `mobile/snapshot.ts` and `mobile/ghost-routes.ts` so phone UI, TUI (`mobile/tui/suggest.ts`), and autopilot (`mobile/autopilot-suggest.ts`) automatically consume `p.ghost`.

## Technical Context

- **Runtime**: Bun + TypeScript (`mobile/` dashboard backend).
- **Existing modules reused**:
  - `mobile/agy-sessions.ts` (`transcriptPath`, session lookup)
  - `mobile/agy-transcript.ts` (`renderAgyEntry`, line parsing)
  - `mobile/pane-session.ts` (`sessionForPane`)
  - `mobile/ghost-routes.ts` (`GET /api/panes/:id/ghost`)
  - `mobile/snapshot.ts` (`paneGhost` + `buildSnapshot`)
  - `mobile/autopilot-suggest.ts` (`decideSuggestion` safety gate)
  - `mobile/tui/suggest.ts` (reads `p.ghost`, no code change needed for ghost text)
- **Configuration (env vars)**:
  - `EM_PI_AGY_GHOST` — set to `0` to disable all `agy` ghost/recap generation (default: enabled).
  - `EM_PI_AGY_LLM_URL` — local Ollama / llama.cpp base URL (default: `http://127.0.0.1:11434`).
  - `EM_PI_AGY_LLM_MODEL` — model name for Ollama `/api/generate` (default: `qwen2.5-coder:3b`; auto-fallback off).
  - `EM_PI_AGY_LLM_TIMEOUT_MS` — request timeout (default: `12000` ms).
  - `EM_PI_AGY_LLM_BACKOFF_MS` — negative cache backoff after failure/malformed output (default: `60000` ms).

## Architecture & Module Breakdown

| File | Change | Responsibility |
|---|---|---|
| `mobile/agy-hints.ts` | New (~160 lines) | Config reader, bounded transcript tail loader (last 32 KB / last 12 user+assistant entries), local Ollama `/api/generate` + llama.cpp `/completion` caller (single JSON prompt returning `{ recap, ghost }`), normalization (recap ≤ 240 chars, ghost single trimmed reply), per-pane cache + single-flight guard + failure backoff + stale-result discard. |
| `mobile/ghost-routes.ts` | Edit (minimal) | When `r.agent === "agy"`, resolve `sessionForPane` transcript file and return cached `{ ok: true, ghost, recap }` (triggering background refresh when idle and uncached) instead of returning `ghost: null` early. Preserve `401` auth and `omp`/`claude` behavior untouched. |
| `mobile/snapshot.ts` | Edit (minimal) | In `paneGhost`, when `agent === "agy"` and `!busy` and `file`, return cached `ghost` from `agyHints.getOrQueue(...)` (non-blocking). Also prune closed panes from `agyHints` alongside `ghosts`. |
| `mobile/tests/agy-hints.test.ts` | New | Unit tests with stubbed `fetch` and temp transcript JSONL covering: cache hit on repeat poll, busy skip, `EM_PI_AGY_GHOST=0`, timeout/malformed JSON backoff, stale in-flight discard when transcript grows, recap clipping, and `decideSuggestion` compatibility. |
| `mobile/tests/ghost-routes.test.ts` | New / Extend | Route tests verifying `GET /api/panes/:id/ghost` for `agy` (idle hit, busy null, 401 unauthorized, disabled null). |

## Data Flow

```text
snapshot.ts (every poll) / GET /api/panes/:id/ghost
  └─ agent === "agy" && !busy && file?
       ├─ cache hit (key === `${sessionId}:${size}:${mtimeMs}`) → return { recap, ghost } immediately
       ├─ in-flight or in backoff window → return { recap: null, ghost: null } immediately (non-blocking)
       └─ miss → queue background job (at most 1 per pane):
            1. read bounded tail of transcript.jsonl (last 32 KB)
            2. parse user + assistant text via renderAgyEntry (strip tool noise)
            3. POST local Ollama /api/generate (format: "json", stream: false, AbortSignal.timeout)
            4. validate & normalize { recap, ghost }
            5. re-check pane is still idle & transcript (size, mtimeMs) unchanged
               ├─ unchanged → store in cache
               └─ changed → discard stale result
            6. on error / timeout / bad JSON → store failedUntil = now + backoffMs
```

## Contracts

Contracts: see contracts/api.md (`EPI-AGGR-CT-001`).

Data model: none (in-memory per-pane cache only; no database schema change).

## Reuse Table

| Existing module / symbol | Reused for |
|---|---|
| `mobile/agy-transcript.ts` (`renderAgyEntry`) | Parsing `transcript.jsonl` user and assistant steps without duplicating JSONL decoding |
| `mobile/agy-sessions.ts` (`transcriptPath`) | Resolving `agy` transcript paths |
| `mobile/pane-session.ts` (`sessionForPane`) | Mapping an `agy` pane to its active transcript file |
| `mobile/ghost-routes.ts` (`GET /api/panes/:id/ghost`) | Serving `ghost` (and `recap`) through the existing authenticated endpoint |
| `mobile/snapshot.ts` (`paneGhost`, `buildSnapshot`) | Surfacing `p.ghost` to phone UI, TUI, and autopilot without new polling |
| `mobile/autopilot-suggest.ts` (`decideSuggestion`) | Guarding generated `agy` ghost replies against sign-offs, risky commands, and commit-and-push |
| `mobile/tui/suggest.ts` (`paneSuggestion`) | Consuming `p.ghost` in the TUI unchanged |

## Risks & Mitigations

| Risk | Mitigation |
|---|---|
| Local Ollama not running or slow | Non-blocking background call, 12 s timeout, 60 s failure backoff, returns `null` cleanly. |
| Large multi-MB transcripts | Bounded tail read (`size - 32768` byte offset, skip partial first line). |
| Prompt leaks into autopilot | Existing `decideSuggestion` (`SIGN_OFF`, `RISKY`, `COMMIT_PUSH`) gates every send. |
| Stale result overwrites newer turn | Re-check `transcriptKey` and busy state before committing cache write. |
| Recap UI placement undecided (FR-010) | Backend computes and caches `recap` alongside `ghost` in one call; UI placement awaits clarification before FE/TUI edit. |

## Verification Strategy

1. `bun test mobile/tests/agy-hints.test.ts` (all unit & edge cases).
2. `bun test mobile/tests/ghost*.test.ts mobile/tests/autopilot-suggest.test.ts` (regression checks).
3. Smoke test against a running local Ollama instance with one idle `agy` pane (confirm `GET /api/panes/:id/ghost` returns non-null and repeated polls hit cache).
