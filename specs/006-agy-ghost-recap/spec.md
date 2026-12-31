---
artifact: spec
feature: 006-agy-ghost-recap
feat_code: AGGR
status: draft
spec_version: 1
created: 2026-12-23
updated: 2026-12-23
pipeline_version: 1.0.10
model: gemini-helium-medium
---
# Feature Specification: Ghost text and session recap for agy panes

**Feature Branch**: `epi-aggr-006-agy-ghost-recap`

**Feature Code (FEAT)**: `AGGR`

**Created**: 2026-12-23

**Status**: Draft

**Input**: `docs/input/agy-ghost-recap.md` — add transcript-based ghost text (suggested next message) and session recap for idle `agy` panes, using local Ollama / llama.cpp first with fallback off, automatic on idle transition with per-turn caching and an opt-out toggle.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Suggested next message (ghost text) for idle agy panes (Priority: P1)

As a user monitoring `agy` panes from the phone dashboard or TUI, I want an idle `agy` pane to expose a suggested next reply through `p.ghost`, so that I can accept it with one tap or `s` / `S` just like `omp` and `claude` panes.

**Why this priority**: Ghost text reuses the existing `GET /api/panes/:id/ghost`, `p.ghost`, TUI (`mobile/tui/suggest.ts`), and autopilot (`mobile/autopilot-suggest.ts`) contracts with zero client changes for the suggestion action.

**Independent Test**: With a local Ollama/llama.cpp stub returning a suggestion and a fixture `agy` transcript, `GET /api/panes/:id/ghost` returns `{ ok: true, ghost: "<suggestion>" }` when the pane is idle, and returns `{ ok: true, ghost: null }` when busy or disabled.

**Acceptance Scenarios**:

1. **Given** an `agy` pane is idle with a readable transcript and local LLM enabled, **When** the pane transitions to idle (or `/api/panes/:id/ghost` is requested after transition), **Then** the server generates a concise next-message suggestion from the latest transcript tail and returns it as `ghost` in both `GET /api/panes/:id/ghost` and the pane snapshot field `p.ghost`.
2. **Given** the suggestion was already generated for the current transcript `(sessionId, size, mtimeMs)`, **When** polling repeats without new transcript output, **Then** the cached suggestion is returned without calling the local LLM again.
3. **Given** the `agy` pane is busy, **When** `/api/panes/:id/ghost` or snapshot runs, **Then** `ghost` is `null` and no LLM request is started.
4. **Given** `EM_PI_AGY_GHOST=0` or the local LLM is unreachable/times out, **When** an `agy` pane goes idle, **Then** `ghost` is `null` and pane polling continues with no error response.

---

### User Story 2 - Session recap for idle agy panes (Priority: P2)

As a user switching back to an idle `agy` pane after working elsewhere, I want a short recap of what `agy` just finished and where it stopped, so that I do not have to scroll the entire transcript to decide my next reply.

**Why this priority**: `agy` does not emit a native recap; producing a 1-2 line recap in the same single local LLM call as ghost text keeps latency and compute bounded.

**Independent Test**: With a fixture `agy` transcript and a mocked local LLM JSON response `{ recap, ghost }`, both values are cached together and exposed via the recap contract without running a second LLM call.

**Acceptance Scenarios**:

1. **Given** an `agy` pane finishes a turn and becomes idle, **When** the server generates the idle hint for that transcript state, **Then** it produces both `recap` (short plain-text summary) and `ghost` (next-message suggestion) in one LLM request and caches them under the same key.
2. **Given** the generated `recap` exceeds the length limit or contains markdown noise, **When** normalized, **Then** it is trimmed to plain single/two-line text within 240 characters.
3. **Given** the transcript advances to a new turn while the pane runs again, **When** the pane next becomes idle, **Then** the stale recap and ghost entry are replaced with fresh output for the new transcript state.

---

### User Story 3 - Autopilot and safety compatibility (Priority: P2)

As a user with autopilot enabled, I want generated `agy` ghost suggestions to pass through the exact same safety rules as `omp`/`claude` suggestions, so that destructive commands or sign-offs are never sent automatically.

**Why this priority**: Generated text is model output, not a human draft; safety parity prevents unintended commands from running.

**Independent Test**: Unit tests feed generated `agy` ghost strings into `decideSuggestion` (`mobile/autopilot-suggest.ts`) and verify destructive commands, commit-and-push (when disabled), and sign-offs are left for the user.

**Acceptance Scenarios**:

1. **Given** an `agy` ghost suggestion matches `SIGN_OFF` or `RISKY` in `mobile/autopilot-suggest.ts`, **When** autopilot evaluates the idle pane, **Then** autopilot leaves the suggestion for the user and logs the reason.
2. **Given** an `agy` ghost suggestion is a safe follow-up and autopilot choices are enabled, **When** the wait elapses and the pane is still idle with the same `ghost`, **Then** autopilot sends it through the existing checked send path.

### Edge Cases

- What happens when an `agy` pane has no linked transcript file yet (brand-new session or missing `~/.gemini/antigravity-cli`)? Return `{ recap: null, ghost: null }` silently without invoking the LLM.
- What happens when local Ollama/llama.cpp returns malformed JSON, non-200 status, or hangs past the timeout? Fail open to `{ recap: null, ghost: null }`, cache a short negative backoff (e.g. 60 s) for that key so polling does not hammer a dead daemon.
- What happens when a pane receives new input or becomes busy while an in-flight LLM request is still running? Discard the late result if the pane is busy or the transcript `(size, mtimeMs)` changed before completion.
- What happens when a transcript file is very large (multi-MB)? Read only the bounded tail window (last N renderable entries / capped bytes) instead of loading the entire transcript.
- What happens when the caller has no valid auth token? `GET /api/panes/:id/ghost` still returns `401`.
- What happens when `agy` runs in a rex `rx:` pane or nested nvim terminal? Because generation reads the transcript rather than scraping the composer cursor, it still works whenever `sessionForPane` resolves a transcript file.

## Requirements *(mandatory)*

### Functional Requirements

- **EPI-AGGR-FR-001**: System MUST generate `agy` ghost text and recap using a local Ollama / llama.cpp HTTP endpoint first, with fallback **off** (no cloud API calls when unavailable).
- **EPI-AGGR-FR-002**: System MUST trigger generation automatically when an `agy` pane is idle and its resolved transcript state `(sessionId, size, mtimeMs)` is not yet cached, bounded to one in-flight request per pane.
- **EPI-AGGR-FR-003**: System MUST provide an opt-out toggle via environment variable `EM_PI_AGY_GHOST=0` that disables both automatic generation and LLM calls for `agy` panes.
- **EPI-AGGR-FR-004**: System MUST read only a bounded tail of the `agy` transcript using existing `mobile/agy-transcript.ts` and `mobile/agy-sessions.ts` helpers (no composer screen-scraping).
- **EPI-AGGR-FR-005**: System MUST cache `{ recap, ghost, transcriptKey, createdAt }` per pane/session so repeated polling of an unchanged idle pane triggers zero LLM calls.
- **EPI-AGGR-FR-006**: System MUST expose generated `agy` ghost text through the existing `GET /api/panes/:id/ghost` endpoint and pane snapshot `p.ghost` field so phone UI, TUI (`mobile/tui/suggest.ts`), and autopilot (`mobile/autopilot-suggest.ts`) work without client-specific branching.
- **EPI-AGGR-FR-007**: System MUST discard an in-flight generation result if the pane became busy or its transcript `(size, mtimeMs)` changed before the LLM responded.
- **EPI-AGGR-FR-008**: System MUST fail open (return `null` values, never HTTP 5xx or blocked snapshots) when the local LLM is unreachable, disabled, times out, or returns unparseable output, and apply a short failure backoff per key.
- **EPI-AGGR-FR-009**: System MUST pass generated `agy` ghost suggestions through the existing `decideSuggestion` guardrails (`mobile/autopilot-suggest.ts`) before any autopilot send.
- **EPI-AGGR-FR-010**: System MUST surface generated `agy` recap in the UI — [NEEDS CLARIFICATION: Confirm where agy recap should appear in phone dashboard and TUI: existing pane card summary/header, or a separate on-demand chip?]

### Key Entities

- **AgyHint**: Cached per pane/session transcript snapshot: `{ paneId, sessionId, transcriptKey, recap: string | null, ghost: string | null, createdAt, failedUntil? }`.
- **LocalHintConfig**: Environment-driven config: `{ enabled: boolean, baseUrl: string, model: string, timeoutMs: number }` targeting Ollama/llama.cpp.

## Non-Functional Requirements

| Category | Priority | Requirement |
|---|---|---|
| Performance | P1 | Cached `GET /api/panes/:id/ghost` and snapshot reads MUST add < 5 ms overhead and never block on LLM latency. |
| Reliability | P1 | Local LLM failures, timeouts (default <= 15 s), or malformed JSON MUST fail open to `null` with negative backoff so polling never loops or stalls. |
| Cost / Privacy | P1 | Zero external cloud API calls: transcript content stays local on the host. |
| Security | P1 | Existing auth (`isAuthed`) gates `GET /api/panes/:id/ghost`; generated ghost text MUST pass `decideSuggestion` before autopilot sends it. |
| Scalability | P2 | At most one in-flight LLM call per pane; bounded transcript tail read (no full multi-MB file load). |
| Maintainability | P2 | Reuse existing `mobile/agy-transcript.ts`, `mobile/pane-session.ts`, `mobile/ghost-routes.ts`, and `mobile/autopilot-suggest.ts`. |
| Observability | P2 | Log cache misses/LLM errors concisely without logging full transcript bodies. |

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **EPI-AGGR-SC-001**: Repeated polling of an unchanged idle `agy` pane makes 0 additional local LLM calls (100% cache hit after first idle generation).
- **EPI-AGGR-SC-002**: `GET /api/panes/:id/ghost` returns within 200 ms even while LLM generation is running asynchronously in the background or when the LLM daemon is stopped.
- **EPI-AGGR-SC-003**: With `EM_PI_AGY_GHOST=0`, 0 LLM requests are issued for any `agy` pane.
- **EPI-AGGR-SC-004**: 100% of generated `agy` ghost suggestions evaluated by autopilot pass through `decideSuggestion` safety checks (sign-off, risky, commit-and-push).
- **EPI-AGGR-SC-005**: With a running local LLM stub and a fixture `agy` transcript, both `ghost` and `recap` are populated cleanly for an idle `agy` pane, and stale results are dropped when the transcript advances.

## Assumptions

- `omp` and `claude` ghost-text parsing in `mobile/ghost.ts` stays unchanged.
- Existing `mobile/tui/suggest.ts` and phone ghost UI already consume `p.ghost` and require no protocol change for ghost text.
- Local Ollama / llama.cpp endpoint defaults follow standard localhost conventions (e.g., `http://127.0.0.1:11434` for Ollama or configurable via env); exact default env var names and endpoint format are finalized in `plan.md`.
- **Product framing**:
  - **Problem**: `agy` panes lack native ghost text and recap, forcing users to manually read transcripts and retype routine follow-ups.
  - **Cheaper alternative considered**: Screen-scraping `agy`'s composer box (rejected — `agy` does not draw dim ghost text or recaps).
  - **Rollback criterion**: Setting `EM_PI_AGY_GHOST=0` immediately restores previous `ghost: null` behavior for all `agy` panes with zero restart migrations or data loss.
