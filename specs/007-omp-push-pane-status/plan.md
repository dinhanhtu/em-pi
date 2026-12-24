---
artifact: plan
feature: 007-omp-push-pane-status
feat_code: PUSH
status: draft
spec_version: 1
created: 2026-12-25
updated: 2026-12-25
pipeline_version: 1.0.12
model: qwen3.8-flash
---
# Implementation Plan: Push pane status from omp and agy

**Feature Code**: `PUSH` | **Spec**: `specs/007-omp-push-pane-status/spec.md` | **Research**: `research.md`

## Summary

Agents that know their own transitions push them to the dashboard (`POST /api/pane-status`), the
dashboard stores a short-lived hint per pane and broadcasts a typed frame (`kind:"pane"` /
`kind:"panes"`) over the existing `/api/events` SSE hub, and clients wake their refresh on the event,
keeping a 30 s safety-net poll for when streams die. The server watcher stays the ground truth:
ask/approval checks always run; only the status screen-read is skipped for fresh hints. No new
dependencies, no WebSocket, no Cloudflare.

## Technical Context

- **Runtime**: Bun + TypeScript, backend `mobile/`, web client `mobile/web/src/`, TUI `mobile/tui/`, Android `android/` (untouched in v1).
- **Existing pieces reused** (anchors):
  - `mobile/routes.ts:183` — `/api/notify` guards to copy: `requireWrite`, `isDirect`, `str()`, `PANE_ID_RE` (`mobile/agents.ts:64`, already accepts `%N` and `rx:*`; pty panes use `%N` too, `mobile/pty.ts:40`).
  - `mobile/events.ts` — `EventHub.publish` sync fan-out; `server.ts:85` is where notification payloads enter the hub today.
  - `mobile/watch.ts` — `startWatcher` already has `kick()` (debounced 400 ms + settle re-look), called from `server.ts:116` for rex signals; pollOnce computes hash-based status.
  - `extensions/em-mobile-notify.ts` — omp extension; events available across extensions: `input`, `before_agent_start`, `turn_end`, `agent_end`, `tool_call`, `session_shutdown` (`pi.on`).
  - `mobile/tui/api.ts:59` `watch()` — SSE parser already tolerates unknown JSON shapes.
  - `mobile/web/src/hooks.ts` `usePoll` — the single polling primitive for views.
- **Config**: reuses `MOBILE_DASHBOARD_URL` + token from `/api/notify` plumbing (no new secrets).

## Constitution Check

No `specs/constitution.md` in this repo (house style = `specs/006-agy-ghost-recap/`); checked
against `.em-sdd/code-quality.md` + AGENTS.md instead:

- [x] ≤ 200 lines/file — new logic gets its own module (`pane-status.ts`), routes stays thin.
- [x] Tests for every change — unit + route + stream tests listed below.
- [x] No refactor outside scope — no changes to ask/approval logic, notification payloads, or Android.
- [x] Reuse over new convention — one hub, one SSE route, one poll primitive; no second event bus.
- [x] Comments WHY only.

## Design Approach & Standards

- **Solution fit**: B from `research.md` (typed SSE frames over the channel that already reaches
  every client). Deliberately NOT built: WebSocket channel, generic pub/sub library, client-side
  state replication, Android live-list refresh, shell-pane push.
- **Status codes** (contract CT-001): 200 `{ok:true}`; 400 unparseable JSON / missing status; 401
  bad/absent token; 403 proxied source; 405 non-POST. Never 5xx for bad input.

### Pattern evaluation

| Pattern / anti-pattern | Decision | Reason |
|---|---|---|
| Observer (EventHub) | APPLY — already exists; extend payloads | routes + watcher publish, streams subscribe |
| Debounce/coalesce | REUSE `startWatcher.kick` for list-change refresh | a burst of pane events must not trigger N polls |
| Cache-aside with TTL | APPLY for hints (`Map<paneId,{status,at}>` checked at read) | freshness window is the whole skip rule; no timers |
| God Object | AVOID | routes.ts and watch.ts are creeping; hint logic lives in new `pane-status.ts`, routes only parses+delegates |
| Premature generalization | AVOID | no generic event-bus abstraction in web: one module-level `onStreamEvent(kind, cb)` list fed by the existing SSE handler |
| Magic numbers | AVOID | `FRESH_MS`, `PRUNE_MS`, `SAFETY_NET_MS` named constants (mirrors `APPROVAL_SETTLE_MS` style) |


## Reuse Table

| Existing module / symbol | Reused for |
|---|---|
| `mobile/routes.ts` `/api/notify` guards (`requireWrite`, `isDirect`, `str`, `PANE_ID_RE`) | identical auth/clamp treatment for `/api/pane-status` |
| `mobile/events.ts` `EventHub.publish` / `handleEvents` | the one live channel; extended with `kind`, not replaced |
| `mobile/server.ts:85` hub wiring | publish call-site pattern for new frames |
| `mobile/watch.ts` `startWatcher.kick` (debounce + settle) | list-change coalescing; no second timer |
| `mobile/watch.ts` `pollOnce` hash/tracker | status derivation that supersedes hints (BL-009) |
| `extensions/em-mobile-notify.ts` (`loadToken`, base url, fire-and-forget fetch) | transport for status pushes |
| `mobile/tui/api.ts` `watch()` SSE parser | frame dispatch point for the TUI |
| `mobile/web/src/hooks.ts` `usePoll` | the wake-aware refresh primitive for all views |

## Risks & Mitigations

| Risk | Mitigation |
|---|---|
| SSE streams die silently through the tunnel (observed twice) | 30 s safety-net poll always on; `retry: 3000`; publish is best-effort sync |
| A wrong hook status hides a pending ask | ask/approval checks never skipped (B-2); polled value supersedes hints |
| Hint flood from `tool_call`-style producers | producer-side dedupe + server change-gate; hint store is O(panes) |
| Old web bundle receives unknown kinds | frames stay `data:` JSON; unknown `kind` values are ignored, notif path byte-identical |
| rex panes cannot inject env | explicitly out of scope; they keep today's polling cadence |
| routes.ts/watch.ts growth past readability | new logic isolated in `pane-status.ts`; route handler stays ~20 lines |

## Project Structure

```text
specs/007-omp-push-pane-status/
├── spec.md clarifications*.md req-coverage.md research.md
├── plan.md                    # this file
├── contracts/EPI-PUSH-CT-001.md  EPI-PUSH-CT-002.md
└── tasks.md testcases.json tc-coverage.md (later phases)
```

Data model: none (in-memory hint store only; no persisted schema, no migration).
Contracts: see `contracts/` — CT-001 (HTTP endpoint, server ↔ agent producers) and CT-002 (SSE
frame shape, server ↔ all three clients).

## File Changes

| File | Change | Content |
|---|---|---|
| `mobile/pane-status.ts` | CREATE (~90 lines) | Hint store: `note(paneId, status, now)`, `fresh(paneId, now)` (age < FRESH_MS), `prune(liveIds, now)`; constants `FRESH_MS=10_000`, `PRUNE_MS=300_000`; value-change gate so BL-007 out-of-order/dupes publish once. |
| `mobile/routes.ts` | MODIFY (+~25) | `POST /api/pane-status` beside `/api/notify`: same guards, status enum check, calls `ctx.paneStatus.note(...)` then `ctx.hub` publish via CT-002 frame; returns 400/401/403 per contract. |
| `mobile/events.ts` | MODIFY (+~20) | Widen the hub payload type to `{kind?: "notif"|"pane"|"panes", ...}` (default treated as notif); keep `handleEvents` writes identical for old frames. |
| `mobile/server.ts` | MODIFY (+~10) | Wire store + publish into ctx; bump `rev` and publish `panes` frames where mutations create/close panes (the places already calling `watcher.kick`/snapshot invalidation); publish `pane` frames when pollOnce flips an inferred status (via a callback from watch). |
| `mobile/watch.ts` | MODIFY (+~12) | In `pollOnce`: skip the status read when `paneStatus.fresh(paneId)` (BL-008) — ask/approval block untouched; when the polled status differs from the last published one, notify the publisher callback (BL-009); call `prune` with the live set (BL-010). |
| `mobile/pty.ts`, `mobile/panes.ts`, `mobile/rex.ts` (launch paths) | MODIFY (+~10 total) | Inject `EM_PI_PANE_ID` = the dashboard pane id into the spawned env (pty.ts:52 env spread; tmux/new-session env; rex block env where the API allows — rex blocks are user-started, so they rely on $TMUX_PANE fallback or are excluded, see Complexity). |
| `extensions/em-mobile-notify.ts` | MODIFY (+~25) | `postStatus(status)` helper (fire-and-forget, `AbortSignal.timeout(1500)`, paneId = `EM_PI_PANE_ID ?? TMUX_PANE ?? null`, silent on any error); `pi.on("input")` and `before_agent_start` → busy, `agent_end`/`turn_end` → idle, `session_shutdown` → idle; dedupe: skip when equal to the last posted status. |
| agy statusline recorder (host chain this repo installs) | MODIFY (~+8) | When the recorded state flips thinking/waiting, background-POST `/api/pane-status` with the same body; never block or fail the statusline (detached, timeout, errors to /dev/null). |
| `mobile/web/src/hooks.ts` | MODIFY (+~25) | Module-level stream-event hook (`onStream(kind, cb)`) fed by the app's SSE handler; `usePoll` accepts an optional `wakeKey` (pane id or `"panes"`): a matching event refetches now and restarts its timer; when the stream is open the default interval becomes 30 s, when closed it stays as configured. |
| `mobile/web/src/App.tsx` (or wherever /api/events is consumed) | MODIFY (+~6) | Route incoming frames by `kind` into `onStream`; notif path unchanged. |
| `mobile/tui/api.ts` | MODIFY (+~10) | `watch()` dispatches by `kind`: notif → today's callback; pane/panes → wake callback for the app. |
| `mobile/tui/app.ts` | MODIFY (+~6) | Tick loop wakes on the callback (single list read now, not on the timer); idle interval to 30 s while the stream is connected. |
| `mobile/tests/pane-status.test.ts` | CREATE | note/fresh/prune/change-gate/out-of-order unit tests. |
| `mobile/tests/pane-status-route.test.ts` | CREATE | CT-001 contract: 200/400/401/403, clamp rules, published frame shape (CT-002), no-token refuse, non-direct 403. |
| `mobile/tests/watch-push.test.ts` | CREATE | pollOnce: fresh hint skips status read but runs ask check; stale hint doesn't; correction publish. |
| `mobile/tests/usage.test.ts`-adjacent | possibly small edit | if the web poll helper is exercised there. |

## Data Flow

```text
omp extension / agy statusline --POST /api/pane-status (loopback, token)
  -> routes: clamp+validate -> paneStatus.note -> hub.publish {kind:"pane",paneId,status} -> every open /api/events stream
       web usePoll(wakeKey) -> immediate refetch + timer reset (30s net while connected)
       TUI watch -> wake tick
       Android -> ignores (unknown kind)
pollOnce (every idleEveryMs / kick) -> fresh pane: skip status read, keep ask/approval
                                     -> disagreeing poll replaces hint + publish correction
create/close pane -> rev++ -> {kind:"panes",rev}
```

## Edge/rollout notes (from spec Edge Cases)

Malformed/oversized bodies reuse the `str()`/`PANE_ID_RE` clamps; unknown pane ids are held and
pruned; publish is sync best-effort — a slow stream drops that write (existing `try/catch` in
`handleEvents.write`); producers stay silent when the dashboard is down; whole feature is additive:
delete the route registrations and old behavior returns.

## Complexity Tracking

- **rex panes**: em-pi does not spawn rex blocks; no env injection is possible. Decision: rex panes
  keep polling (and $TMUX_PANE never exists there). Simpler and honest; listed as an explicit
  exclusion, not a stub.
- **Why wake-keyed web refetch instead of a global event bus**: one Map of kind→callbacks is enough
  for two call sites; a context/store would be the premature-generalization pattern rejected above.
- **Why turn_end and agent_end both post idle**: a routine step can end without `agent_end`
  ordering guarantees; the change-gate in the extension dedupes cost.

## Dependencies

None external. Ordering: server pieces (pane-status.ts → events.ts → routes.ts → watch.ts) first
(closed-loop testable), then clients (web, TUI), then producers (extension, statusline), then
env injection. `just`/scripts unchanged; `bun run typecheck` + targeted tests gate each step.
