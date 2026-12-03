---
artifact: tasks
feature: 001-remote-control-plane
feat_code: RCP
status: draft
spec_version: 1
created: 2026-12-03
updated: 2026-12-03
pipeline_version: 1.0.10
model: anthropic/claude-sonnet-5-5
---
# Tasks: Remote control plane for agent sessions

**Input**: `specs/001-remote-control-plane/` (spec.md, plan.md, contracts/api.md)

## Phase 1: Setup

- [x] EPI-RCP-INFRA-001 Add `web-push` dependency and `mobile/auth.ts` (token load incl. `~/.config/em-pi/mobile-token`, `requireWrite`, `isDirect`); move auth out of `server.ts` (~10m, ~12k tok, human ~1h)

## Phase 2: User Story 2 - Talk to an agent (P1)

- [x] EPI-RCP-BE-001 [US2] `mobile/agents.ts` + `mobile/screen.ts`: known-agent gating, key allowlist, capture and send (~12m, ~14k tok, human ~2h) [CT:EPI-RCP-CT-001]
- [x] EPI-RCP-FE-001 [US2] `public/pane.js` + tab shell in `index.html`: screen view refreshed every 1.5 s, input bar, key buttons (~12m, ~14k tok, human ~2h) [CT:EPI-RCP-CT-001]

## Phase 3: User Story 1 - Finish notifications (P1)

- [x] EPI-RCP-BE-002 [US1] `mobile/push.ts`: VAPID bootstrap, subscription store 0600, `sendToAll` pruning 404/410 (~12m, ~14k tok, human ~2h) [CT:EPI-RCP-CT-001]
- [x] EPI-RCP-BE-003 [US1] `mobile/notify.ts`: finish handling, 30 s per-pane dedupe, idle watcher (active 10 s, quiet 20 s) (~12m, ~14k tok, human ~2h)
- [x] EPI-RCP-BE-004 [US1] `mobile/routes.ts` + `server.ts` wiring for all contract routes (~10m, ~12k tok, human ~1h) [CT:EPI-RCP-CT-001]
- [x] EPI-RCP-FE-002 [US1] `public/sw.js`, `public/push.js`, enable-notifications button, `?pane=` deep link (~12m, ~14k tok, human ~2h) [CT:EPI-RCP-CT-001]
- [x] EPI-RCP-BE-005 [US1] `extensions/em-mobile-notify.ts`: `agent_end` hook (main agent only) posting to `/api/notify` (~8m, ~10k tok, human ~1h)

## Phase 4: User Story 3 - em tasks (P2)

- [x] EPI-RCP-BE-006 [US3] `mobile/emtasks.ts`: run `em tasks --json`, strip log noise, return tasks (~8m, ~10k tok, human ~1h) [CT:EPI-RCP-CT-001]
- [x] EPI-RCP-FE-003 [US3] `public/tasks.js`: Tasks tab grouped by feature with status filter (~10m, ~12k tok, human ~1.5h) [CT:EPI-RCP-CT-001]

## Phase 5: Polish and QA

- [x] EPI-RCP-QA-001 Bun tests: key allowlist, pane gating, task parsing, idle state machine and dedupe, auth gate, push pruning (~12m, ~14k tok, human ~2h)
- [x] EPI-RCP-QA-002 Run server, exercise every route with curl, typecheck (`npm run typecheck`) (~8m, ~8k tok, human ~1h)
- [x] EPI-RCP-DOC-001 Update `mobile/README.md`: new tabs, push setup, token file, agent hook install (~6m, ~6k tok, human ~45m)

## Reuse Table

Reuse Table: see plan.md (`mobile/tmux.ts`, `mobile/detect.ts`, token auth, tunnel, `em tasks --json`).
