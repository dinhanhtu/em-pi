---
artifact: spec
feature: 007-omp-push-pane-status
feat_code: PUSH
status: draft
spec_version: 1
created: 2026-12-25
updated: 2026-12-25
pipeline_version: 1.0.12
model: qwen3.8-flash
---
# Feature Specification: Push pane status from omp and agy instead of polling

**Feature Branch**: `epi-push-007-omp-push-pane-status`

**Feature Code (FEAT)**: `PUSH`

**Created**: 2026-12-25

**Status**: Draft

**Input**: `docs/input/omp-push-pane-status.md` + `specs/007-omp-push-pane-status/clarifications-resolved.md` — pane state (busy/idle/attention) reaches clients by polling today (server scrapes screens ~every 3s, clients poll data endpoints); agents that know their own transitions should push them, em-pi should broadcast on the existing `/api/events` stream, and clients should refresh on the event with the poll demoted to a 30s safety net.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Status changes reach the phone within a second (Priority: P1)

As a person watching agent panes on the phone web dashboard or the TUI, I want a pane's busy/idle/attention change to appear on my screen shortly after the agent's turn changes, so that the phone stops lagging the PC by seconds.

**Why this priority**: This is the visible complaint the feature exists for; the whole push path (agent → server → client) must land for anything else to matter.

**Independent Test**: With the dashboard running and a phone browser (or the TUI) open on the panes list, finish an `omp` turn in a pane; the card's status flips without waiting for a poll tick. Delivers value on its own even if server-side scrape suppression is not yet done.

**Acceptance Scenarios**:

1. **Given** a connected SSE stream and an `omp` pane whose agent just ended its turn, **When** the agent's hook posts `/api/pane-status` with `status=idle`, **Then** every connected client receives a `pane` event naming that pane within 500 ms and the web view refetches that pane immediately.
2. **Given** the TUI is showing the pane list over an open event stream, **When** any `pane` or `panes` event arrives, **Then** the TUI performs its next single list read now instead of on the timer.
3. **Given** an `agy` pane runs its installed statusline, **When** agy flips between thinking and waiting, **Then** the recorder posts the status and the same event reaches clients.
4. **Given** a client whose SSE stream has dropped, **When** no event arrives, **Then** its safety-net poll (30 s) still updates the list — no client is left stale beyond the safety net.

---

### User Story 2 - The server stops scraping fresh panes (Priority: P2)

As the machine owner, I want the pane watcher to trust a young pushed status instead of re-reading that pane's screen, so that fewer tmux/pty captures happen and the dashboard carries less load.

**Why this priority**: The server-side saving and resilience proof matter, but the feature is already useful without them.

**Independent Test**: With hooks posting normally, count screen-capture reads per minute for agent panes: fresh-status panes are skipped for status while their ask/approval checks still run; kill the hook feed and the old cadence returns within the freshness window.

**Acceptance Scenarios**:

1. **Given** a pane whose last pushed status is younger than the freshness window (~10 s), **When** `pollOnce` runs, **Then** that pane's status screen-read is skipped while ask and approval checks still execute.
2. **Given** an agent that never posts status (old version, crashed hook, or a user-started process outside em-pi), **When** polls run, **Then** its status is derived exactly as today.
3. **Given** a pushed status and a poll that disagrees with it, **When** the poll result lands, **Then** the polled value replaces the pushed one and clients get a corrected `pane` event.

---

### User Story 3 - List changes are announced, not discovered (Priority: P3)

As a phone user, I want a newly opened or closed pane to appear (or vanish) on my list promptly, so that I never wait a poll cycle to act on a pane another window just started.

**Why this priority**: Mutation routes already know when panes change; announcing it is a small, low-risk addition on top of US1.

**Independent Test**: From the dashboard start a new agent pane; the pane list of another connected client updates without waiting for its poll tick.

**Acceptance Scenarios**:

1. **Given** connected clients, **When** a pane is created or closed through any dashboard route, **Then** a `panes` event (with a changed revision counter) is published to the stream.
2. **Given** the Android app receiving the same stream, **When** it parses a `panes` or `pane` event it does not use, **Then** it ignores it without surfacing a notification or error.

---

### Edge Cases

- SSE streams through the tunnel close on their own sometimes (observed during testing, and after QUIC drops): the safety-net poll and the existing `retry: 3000` reconnect must keep the system correct with no events at all for long stretches.
- Out-of-order or duplicate pushes (a late `idle` after a newer `busy`): the server keeps each pane's newest hint by arrival time and only ever publishes the newest known value.
- A push names a pane id that does not exist (stale env, dead pane): it is held briefly so a racing list can match it, and pruned when the pane list no longer contains it.
- No token configured (write routes disabled): pushes are refused, and the whole system behaves exactly as today — push is an enhancement, never a dependency.
- A slow client whose SSE backpressure would stall a write: publishing never blocks the request that triggered it.
- A shell (non-agent) pane: no status producer exists (E-1 resolved: out of scope); list-change hints still cover it.
- Hook payload with oversized or malformed fields: clamped or rejected like `/api/notify` already does; a malformed body never reaches clients.
- Two dashboards (ports 4790/4799) on one machine: hooks post to the configured `MOBILE_DASHBOARD_URL` only; the other dashboard keeps its polling behavior.

## Requirements *(mandatory)*

### Functional Requirements

- **EPI-PUSH-FR-001**: System MUST accept `POST /api/pane-status` carrying `{paneId?, session?, status: "busy"|"idle"|"attention", runStart?, lastPrompt?, source}` from this machine only (`isDirect`) and only with the write token, with the same field clamping as `/api/notify`.
- **EPI-PUSH-FR-002**: System MUST publish an accepted pushed status immediately (clarification C-1) to every open event stream as a JSON payload with `kind: "pane"` and fields `{paneId, status}`, without waiting for the next poll.
- **EPI-PUSH-FR-003**: Event stream frames MUST remain plain single-`data:` JSON with a `kind` field (`"notif"` default for today's payloads, plus `"pane"` and `"panes"`); `event:` lines MUST NOT be used (clarification D-2), so existing parsers ignore new kinds safely.
- **EPI-PUSH-FR-004**: System MUST publish `kind: "panes"` with a monotonically changed revision whenever the pane list gains or loses a pane through any dashboard route.
- **EPI-PUSH-FR-005**: Every pane em-pi itself starts (tmux, pty, and rex backends) MUST receive `EM_PI_PANE_ID`; agent hook/statusline producers MUST send `$EM_PI_PANE_ID` and fall back to `$TMUX_PANE`, and either may be absent for user-started agents (the push is then refused as anonymous and ignored for status, without affecting `/api/notify`).
- **EPI-PUSH-FR-006**: The `omp` side producer MUST be the existing em-pi omp extension (agent start/end/attention events, main agent only, fire-and-forget with a short timeout); the `agy` side producer MUST be the installed statusline recorder posting the same route directly (clarification D-1). Neither producer may block or fail the agent when the dashboard is down.
- **EPI-PUSH-FR-007**: The idle watcher MUST keep ask, approval and session-file checks on every poll (clarification B-2) and skip only the status screen-read for a pane whose pushed status is younger than the freshness window (~10 s).
- **EPI-PUSH-FR-008**: The web client MUST refetch a polled view immediately on a matching `pane`/`panes` event and, while its event stream is connected, poll at the 30 s safety net (clarification B-1); the TUI tick MUST wake on the same events.
- **EPI-PUSH-FR-009**: Pushed payloads and published events MUST carry only pane ids and short enum-like status strings (plus existing clamped `runStart`/`lastPrompt` echo fields on the request) — no transcript or screen text is ever published to clients.
- **EPI-PUSH-FR-010**: System MUST prune pane-status hints that no listed pane matches and that are older than a few minutes, so a crashed agent cannot pin a phantom status.
- **EPI-PUSH-FR-011**: When no client is subscribed to the event stream, the watcher MUST behave as today (it already gates on subscribers); accepting pushes MUST not create background timers beyond existing ones.

### Key Entities

- **PaneStatusHint**: newest pushed status for one pane — `{paneId, status, at, runStart?, lastPrompt?, source}`; lives in the server's per-pane cache; superseded by a poll's derived status; pruned when the pane disappears.
- **StreamEvent**: the JSON line every open `/api/events` response carries — today's notification shape plus the new `kind` discriminator.

## Non-Functional Requirements

- **Performance**: an accepted push appears on every connected stream within 500 ms; accepting a push costs at most a map write and a sync fan-out (no I/O in the request path beyond the read).
- **Load**: while a client's stream is connected, its list-endpoint requests drop from the current fast poll to the 30 s safety net; per-poll screen captures for freshly pushed panes are skipped.
- **Reliability**: with all producers absent the system behaves exactly as today (polling, notifications, watcher); a dropped tunnel stream self-heals by reconnect and the safety-net poll bounds staleness at 30 s.
- **Security**: `/api/pane-status` is write-gated and loopback-only like `/api/notify`; nothing beyond ids/status enum strings reaches remote clients.
- **Compatibility**: Android app and older web bundles ignore `pane`/`panes` payloads without visible change (C-3: app live-refresh is a later pass).
- **Observability**: pane-status pushes are counted with the existing usage-event machinery so request-drop and producer-health claims are measurable.
- **Maintainability**: every touched and new file stays ≤ 200 lines; tests accompany each behavior below.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **EPI-PUSH-SC-001**: 95% of agent turn transitions reach a connected phone browser within 1.5 s (vs. up to ~6 s today: 3 s scrape + client poll).
- **EPI-PUSH-SC-002**: With event streams connected, `/api/panes` request volume per device falls by at least 80% versus today's cadence, measured via the usage log.
- **EPI-PUSH-SC-003**: With hooks healthy for ≥ 2 agent panes, per-poll screen-capture reads for agent panes drop by at least 40% (skip-fresh), and ask/approval detection latency is unchanged.
- **EPI-PUSH-SC-004**: With every producer disabled, the existing watcher/notification test suites pass unchanged (zero-regression fallback).

## Assumptions

- PROJ is `EPI` and the FEAT token `PUSH` follows the numbering style of `specs/006-agy-ghost-recap` (this repo has no `specs/constitution.md`; where the two disagree, 006's house style wins).
- No `requirements-inventory.json` exists for this feature (internal, no SRS): the Requirement Coverage Gate and trace-audit report Hop 1 as N/A, and FRs trace to the input document + resolved clarifications instead.
- Not a UI feature: no new or restyled components, no design reference needed (UI/visual gate skipped with that justification).
- Ask/approval *answering* stays fully screen/file-backed; pushes never gate any approval action.
- `MOBILE_DASHBOARD_URL` + token plumbing that `/api/notify` already uses is the config surface for both producers; no new secrets.
- Implementation may touch: `mobile/routes.ts`, `mobile/events.ts`, `mobile/watch.ts`, `mobile/pane-status.ts` (new), `mobile/panes.ts`/launch paths (env inject), `extensions/em-mobile-notify.ts`, agy statusline recorder, `mobile/web/src/hooks.ts`, `mobile/tui/api.ts`+`app.ts`, plus tests.
