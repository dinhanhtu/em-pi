---
artifact: tasks
feature: 007-omp-push-pane-status
feat_code: PUSH
status: draft
spec_version: 1
created: 2026-12-25
updated: 2026-12-25
pipeline_version: 1.0.12
model: qwen3.8-flash
---
# Tasks: Push pane status from omp and agy

**Feature**: `007-omp-push-pane-status` | **Feature Code**: `PUSH`
**Spec**: `specs/007-omp-push-pane-status/spec.md` | **Plan**: `plan.md` | **Contracts**: `contracts/EPI-PUSH-CT-001.md`, `contracts/EPI-PUSH-CT-002.md`

## Reuse Table

| Element | Decision | Target (inventory id) | Justification (required for NEW) |
|---------|----------|------------------------|-----------------------------------|
| `/api/notify` guards (`requireWrite`,`isDirect`,`str`,`PANE_ID_RE`) | REUSE | mobile/routes.ts@mobile/routes.ts:183 | — |
| `EventHub.publish` / `handleEvents` | REUSE | mobile/events.ts@mobile/events.ts | — |
| `startWatcher.kick` debounce+settle | REUSE | mobile/watch.ts@mobile/watch.ts | — |
| `pollOnce` hash/tracker | REUSE | mobile/watch.ts@mobile/watch.ts | — |
| omp extension transport (`loadToken`, base url, fetch) | REUSE | extensions/em-mobile-notify.ts@extensions/em-mobile-notify.ts | — |
| `mobile/tui/api.ts` `watch()` SSE parser | REUSE | mobile/tui/api.ts@mobile/tui/api.ts:59 | — |
| `mobile/web/src/hooks.ts` `usePoll` | REUSE | mobile/web/src/hooks.ts@mobile/web/src/hooks.ts | — |
| pane-status hint store | NEW | — | nothing in the repo holds freshness-gated per-pane hints; a Map with `at` timestamps + change-gate is 90 lines and keeps routes/watch pure |
| `kind` field on hub payloads | NEW | — | extension of the existing payload type: today's payloads have no discriminator; adding one is the compatibility contract CT-002 |

## Phase 1: Foundation (closed-loop store + channel)

- [ ] EPI-PUSH-BE-001 [P] [US1] Create `mobile/pane-status.ts` (~90 lines): hint `Map<paneId,{status,at}>`, `note()` with newest-arrival-wins + value-change gate returning whether to publish, `fresh(paneId, now)` (< `FRESH_MS=10_000`), `prune(liveIds, now)` (`PRUNE_MS=300_000`); named constants only. [BH:BL-006,BL-007,BL-010,DATA-001,DATA-003] [TC:TC-014,TC-015] (~20m, ~4k tok, human 1h)
- [ ] EPI-PUSH-BE-002 [P] [US1] Widen `mobile/events.ts` hub payload to the CT-002 union (`kind?: "notif"|"pane"|"panes"`, paneId/status/rev optional); `handleEvents` byte-unchanged for kind-less notif payloads. [CT:EPI-PUSH-CT-002] [BH:DATA-002] [TC:TC-013] (~15m, ~3k tok, human 0.5h)

**Checkpoint**: `bun run typecheck` green; nothing published yet.
**Phase estimate**: 2 tasks, ~35m AI, ~7k tokens, human 1.5h

## Phase 2: US1 — push path end to end

- [ ] EPI-PUSH-BE-003 [US1] [CT:EPI-PUSH-CT-001] Add `POST /api/pane-status` to `mobile/routes.ts` next to `/api/notify`: body parse, status enum check (400), token/direct guards, clamps, `ctx.paneStatus.note`, publish `{kind:"pane"}` frame, `{ok:true,published:n}`. Handler ≤ ~25 lines. Depends: BE-001/002. [BH:API-008,API-009,API-010,AUTH-006,BL-006] [TC:TC-001,TC-005,TC-006,TC-007] (~25m, ~5k tok, human 1h)
- [ ] EPI-PUSH-BE-006 [US1] Inject `EM_PI_PANE_ID` = dashboard pane id into every em-pi-started pane env: `mobile/pty.ts:52` spawn spread; tmux launch template in `mobile/panes.ts` (export before the agent command); document that rex panes keep `$TMUX_PANE`/polling. [BH:INT-006] [TC:TC-020] (~20m, ~4k tok, human 1h)
- [ ] EPI-PUSH-BE-007 [P] [US1] `extensions/em-mobile-notify.ts`: `postStatus(busy|idle)` fire-and-forget (`EM_PI_PANE_ID ?? TMUX_PANE`, 1.5 s timeout, last-posted dedupe, silent failure); hooks `input`/`before_agent_start`→busy, `agent_end`/`turn_end`/`session_shutdown`→idle. [CT:EPI-PUSH-CT-001] [BH:INT-004] [TC:TC-001,TC-003] (~20m, ~4k tok, human 1h)
- [ ] EPI-PUSH-INFRA-001 [P] [US1] Extend the agy statusline recorder (host chain installed per skill/agy README): on thinking/waiting flip, background-POST `/api/pane-status` (token/url from the same config the recorder already reads), never blocking or failing agy. [CT:EPI-PUSH-CT-001] [BH:INT-005] [TC:TC-003] (~20m, ~4k tok, human 1h)
- [ ] EPI-PUSH-FE-001 [US1] `mobile/web/src/hooks.ts`: module-level `onStream(kind, cb)` fed by the app's `/api/events` consumer (`App.tsx` routes frames by kind; notif path untouched); `usePoll(url, ms, gone, wakeKey?)` — matching event refetches now + resets timer; 30 s safety net (`SAFETY_NET_MS`) while stream connected, old cadence when not. Pane views pass `wakeKey`. [CT:EPI-PUSH-CT-002] [BH:INT-007,UI-006] [TC:TC-001,TC-004,TC-013] (~30m, ~6k tok, human 1.5h)
- [ ] EPI-PUSH-FE-002 [P] [US1] TUI: `mobile/tui/api.ts` `watch()` dispatches by `kind` (notif → current callback; pane/panes → new wake callback); `mobile/tui/app.ts` tick loop wakes on it and uses the 30 s net while connected. [CT:EPI-PUSH-CT-002] [BH:INT-007] [TC:TC-002,TC-004] (~25m, ~5k tok, human 1h)

**Checkpoint**: manual — start a pane, end an omp turn, phone flips < 1.5 s.
**Phase estimate**: 6 tasks, ~140m AI, ~28k tokens, human 6.5h

## Phase 3: US2 — watcher trusts fresh hints

- [ ] EPI-PUSH-BE-005 [US2] `mobile/watch.ts` `pollOnce`: skip only the status screen-read when `paneStatus.fresh()` (ask/approval blocks untouched); polled status supersedes the hint and, on disagreement, publishes the correction frame; prune hints against the live id set each pass. [BH:BL-008,BL-009,BL-010,BL-011] [TC:TC-008,TC-009,TC-010,TC-017] (~25m, ~5k tok, human 1.5h)

**Checkpoint**: capture-count check: 2 freshly pushed agent panes ⇒ fewer screen reads per poll.
**Phase estimate**: 1 task, ~25m AI, ~5k tokens, human 1.5h

## Phase 4: US3 — list changes announced

- [ ] EPI-PUSH-BE-004 [US3] `mobile/server.ts`: pane-rev counter; publish `{kind:"panes",rev}` wherever a pane is created/closed (routes + rex/pty lifecycle paths already calling `watcher.kick`); connect `ctx.paneStatus` + hub so BE-003/005 can publish (single publish helper). Shell panes get list hints only, no producer. [CT:EPI-PUSH-CT-002] [BH:API-011,BL-009] [TC:TC-010,TC-011,TC-019] (~25m, ~5k tok, human 1h)

**Checkpoint**: start/close a pane with a client attached — one panes frame each, immediate.
**Phase estimate**: 1 task, ~25m AI, ~5k tokens, human 1h

## Phase 5: Compatibility (Android)

- [ ] EPI-PUSH-AND-001 [P] [US3] Verify the Android `EventService` SSE parse ignores `kind:"pane"/"panes"` frames silently (no notification, no error dialog); add the minimal guard/test if the parser assumes notif fields. [BH:UI-007] [TC:TC-012] (~15m, ~3k tok, human 0.5h)

**Phase estimate**: 1 task, ~15m AI, ~3k tokens, human 0.5h

## Phase 6: Tests, observability, polish

- [ ] EPI-PUSH-QA-001 [P] `mobile/tests/pane-status.test.ts`: note/change-gate/fresh window/prune/out-of-order-late-replay unit coverage. [BH:BL-006,BL-007,DATA-003] [TC:TC-014,TC-015] (~20m, ~4k tok, human 0.5h)
- [ ] EPI-PUSH-QA-002 [P] `mobile/tests/pane-status-route.test.ts`: CT-001 matrix — 200/400/401/403, clamps, null paneId accepted-but-not-published, published frame shape. [CT:EPI-PUSH-CT-001] [BH:API-008,API-009,API-010,AUTH-006,DATA-001] [TC:TC-005,TC-006,TC-007] (~25m, ~5k tok, human 1h)
- [ ] EPI-PUSH-QA-003 [P] `mobile/tests/watch-push.test.ts`: fresh hint skips status read while ask check runs; stale hint doesn't skip; correction publishes; zero-hint behavior byte-equal to today (fallback invariant). [BH:BL-008,BL-011] [TC:TC-008,TC-009,TC-010,TC-017] (~25m, ~5k tok, human 1h)
- [ ] EPI-PUSH-QA-004 [P] stream test: kind-less payload output unchanged; pane/panes frames serialize per CT-002; stalled subscriber cannot block a publish (EC5). [CT:EPI-PUSH-CT-002] [BH:DATA-002] [TC:TC-013,TC-016] (~20m, ~4k tok, human 0.5h)
- [ ] EPI-PUSH-BE-008 [P] Count `/api/pane-status` pushes via the existing usage-event machinery (SC-002/003 measurable; push counts per pane visible in the debug view); verify hooks target only `MOBILE_DASHBOARD_URL` on a two-dashboard box. [BH:INT-004] [TC:TC-018] (~15m, ~3k tok, human 0.5h)
- [ ] EPI-PUSH-QA-005 Live e2e pass on the phone-width harness (start pane → turn → close; TUI wake; agy flip; stream-kill 30 s net), record SC-001/002 measurements; full `bun run typecheck` + targeted `bun test mobile/tests/` files. [TC:TC-001,TC-002,TC-003,TC-011,TC-020] [BH:UI-006,INT-007] (~30m, ~6k tok, human 1.5h)

**Checkpoint**: all targeted tests + typecheck green; sa-review warning #1 (observability) closed.
**Phase estimate**: 6 tasks, ~135m AI, ~27k tokens, human 5h

## Dependencies & Execution Order

```text
BE-001,BE-002 (parallel) ─> BE-003 ─┐
BE-006,BE-007,INFRA-001 (parallel, need BE-003 route) ─├─> FE-001,FE-002 (parallel, need BE-004 frames)
BE-004 (needs BE-001/002) ──────────┘
BE-005 (needs BE-001)      AND-001 (independent after BE-002)
QA-001..004 after their implementation tasks; BE-008 after BE-003; QA-005 last.
```

Parallel opportunities: BE-001‖BE-002; BE-006‖BE-007‖INFRA-001; FE-001‖FE-002; AND-001 anytime after BE-002; QA-001..004 mutually parallel.

**Feature total**: 17 tasks, ~375m AI time, ~75k tokens (+75k full-stack pipeline overhead), human ~16h

> Import to dashboard after saving: `em import-tasks 007-omp-push-pane-status` (or `/sdd-import`).
