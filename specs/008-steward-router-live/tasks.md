---
artifact: tasks
feature: 008-steward-router-live
feat_code: ROUTE
status: draft
spec_version: 2
created: 2026-12-25
updated: 2026-12-25
pipeline_version: 1.0.12
model: alibaba-token-plan/qwen3.8-flash
---
# Tasks: Steward router live slice on the phone

**Feature**: `008-steward-router-live` | **Feature Code**: `ROUTE`
**Spec**: `specs/008-steward-router-live/spec.md` | **Plan**: `plan.md` | **Contracts**: `contracts/EPI-ROUTE-CT-001.md`, `contracts/EPI-ROUTE-CT-002.md` | **ADR**: `docs/decisions/ADR-002.md`

## Reuse Table

| Element | Decision | Target (inventory id) | Justification (required for NEW) |
|---------|----------|------------------------|-----------------------------------|
| `askModel` (injectable `post`) | REUSE | model/steward/llama.ts@model/steward/llama.ts:12 | — |
| `grammarFor` / `buildShown` / `parseDecision` | REUSE | model/steward/grammar.ts, prompt.ts, decision.ts | — |
| catalog build + `indexOf` | REUSE | model/catalog/build.ts, retrieve.ts | — |
| `gatherFacts` / `gatherDesk` | REUSE | mobile/steward-facts.ts, steward-desk.ts | — |
| `requireWrite` / `isAuthed` / `PANE_ID_RE` | REUSE | mobile/auth.ts, agents.ts | — |
| route-chain mount pattern | REUSE | mobile/route-chain.ts:91 | — |
| StewardTalk input + StewardSends card | REUSE | mobile/web/src/ui/StewardTalk.tsx, StewardSends.tsx | — |
| existing send / start-pane / call routes | REUSE | mobile/routes.ts (send), start-pane route | — |
| usage-event counter (007 precedent) | REUSE | mobile/usage.ts | — |
| router core module | NEW | — | no module snapshots-world→World and applies the serving budget today; harness `run.ts` is offline CLI code, not importable live state |
| live row collection | NEW | — | `model/data/` holds fixture jsonl only; nothing appends/caps JSONL in the server; ~40 lines, keeps router.ts pure |
| `routerLogic.ts` pure client helpers | NEW | — | views are untestable DOM-heavy; a pure decide/label module mirrors the existing `logic.ts` precedent in this app |

## Phase 1: Foundation (router core + collection)

- [x] EPI-ROUTE-BE-001 [P] [US1] Create `mobile/router.ts` (~140 lines): named consts (`ROUTE_BUDGET_MS=1500`, `HEALTH_TTL_MS=5000`, `LIVE_CAP_ROWS=20000`, `SESSION_WINDOW_MS=120000`; `EM_ROUTER_URL` default `http://127.0.0.1:11436`), `snapshotWorld()` from `gatherFacts`/`gatherDesk` + startable projects + openable docs + cached catalog, `routeOnce(text, deps)` = buildShown/grammarFor → `askModel` with abort-bound `post` → `parseDecision` → `{state, reason, decision, label, tookMs}`; module single-flight; TTL `routerStatus()` `/health` probe storing `{up,lastError,p50Ms,lastAt}`. [BH:BL-012,BL-013,BL-014,API-012,API-016,INT-009] [TC:TC-001,TC-011,TC-013,TC-014] (~30m, ~6k tok, human 1.5h)
- [x] EPI-ROUTE-BE-002 [P] [US2] Create `mobile/router-collect.ts` (~70 lines): append `{ts,port,text,shown,proposed,accepted,edited}` row to `model/data/live.jsonl` (lazy, mode 0600), pending-proposal map keyed by id with `SESSION_WINDOW_MS` expiry, `finish(id, action, edited)` completing the row in place, cap trim oldest-first with a `router_trim` usage event, write failure recorded once not per row. [CT:EPI-ROUTE-CT-002] [BH:DATA-004,DATA-005,DATA-006] [TC:TC-006,TC-007,TC-008,TC-009] (~25m, ~5k tok, human 1h)

**Checkpoint**: `bun run typecheck` green; nothing mounted yet.
**Phase estimate**: 2 tasks, ~55m AI, ~11k tokens, human 2.5h

## Phase 2: US1 — propose and confirm

- [x] EPI-ROUTE-BE-003 [US1] [CT:EPI-ROUTE-CT-001] Create `mobile/router-routes.ts` `handleRouter(req,url,token)`: `POST /api/router` (requireWrite, body parse, trim+600 clamp, 400 on empty, delegate to `routeOnce`, always 200 for model outcomes incl. off-reasons), `POST /api/router/confirm` (requireWrite, `{id,action}` → `collect.finish`, 404 unknown/expired, executes nothing), `GET /api/router/status` (isAuthed, cached probe + row count only); mount in `mobile/route-chain.ts` after `handleSteward`. [BH:API-012,API-013,API-015,API-016,AUTH-007] [TC:TC-012,TC-015,TC-017] (~25m, ~5k tok, human 1h)
- [x] EPI-ROUTE-FE-001 [P] [US1] Create `mobile/web/src/routerLogic.ts` (~70 lines, pure): `showRoute(status, paneChosen)`, `proposalLabel(decision, world)` words-only card copy, `confirmBody(id, executed)`, `refusalFor(decision, livePanes)` stale-target check; no DOM. [BH:UI-009,BL-016] [TC:TC-004,TC-005] (~20m, ~4k tok, human 1h)
- [x] EPI-ROUTE-FE-002 [US1] Wire `mobile/web/src/ui/StewardTalk.tsx`: Route chip per `showRoute` (hidden while `up:false`; never in an open pane — UI-012), tap → POST /api/router; `proposed` renders one StewardSends-shaped card (single Confirm/Cancel, `danger:confirm` calls list method+route+args verbatim); Confirm → `refusalFor` revalidation → POST /api/router/confirm → existing send/start/call/show route with untouched text (skip counts leading words only); `none`/`off` → one muted reason line, box unchanged. [CT:EPI-ROUTE-CT-001] [BH:UI-008,UI-009,UI-010,UI-011,BL-015,BL-016,INT-009] [TC:TC-002,TC-003,TC-005,TC-016,TC-018] (~30m, ~6k tok, human 1.5h)
- [x] EPI-ROUTE-FE-003 [P] [US2] Manual-override marking: when the person sends within `SESSION_WINDOW_MS` to a target different from a pending card, call `/api/router/confirm` with the manual action + `edited:true` (routerLogic helper already builds the body). [CT:EPI-ROUTE-CT-002] [BH:DATA-005] [TC:TC-007] (~15m, ~3k tok, human 0.5h)

**Checkpoint**: manual — live router up, one message routes, card confirms, pane receives.
**Phase estimate**: 4 tasks, ~90m AI, ~18k tokens, human 4h

## Phase 3: US3 — degrade and observe

- [x] EPI-ROUTE-FE-004 [P] [US3] Show router health where steward settings live (`useStewardPrefs` panel): one line `router up · p50 290 ms` / `router down (lastError)` from `GET /api/router/status`; refresh with the panel, no new poll loop. [BH:API-014,AUTH-007] [TC:TC-010] (~15m, ~3k tok, human 0.5h)
- [x] EPI-ROUTE-INFRA-001 [P] [US2] `.gitignore`: add `model/data/live.jsonl` next to the existing model-data exclusions. [BH:DATA-006] [TC:TC-006] (~2m, ~0.5k tok, human 0.1h)

**Checkpoint**: stop `llama-router.service` → chip gone, zero behavior delta; restart → back within TTL.
**Phase estimate**: 2 tasks, ~17m AI, ~3.5k tokens, human 0.6h

## Phase 4: Tests

- [x] EPI-ROUTE-QA-001 [P] `mobile/tests/router-core.test.ts` with stub `post`: proposal/none/reject (unseen id), timeout → `off(timeout)` + late-answer discarded, single-flight busy, snapshot built per request (panes change between calls), label text. [BH:BL-012,BL-013,BL-014,API-016] [TC:TC-001,TC-011,TC-012,TC-013] (~25m, ~5k tok, human 1h)
- [x] EPI-ROUTE-QA-002 [P] `mobile/tests/router-routes.test.ts`: CT-001 matrix — 401/403, 400 empty/non-JSON, 405, 200 shapes with stubbed core, confirm endpoint 404/finish, status payload has no message text. [CT:EPI-ROUTE-CT-001] [BH:API-012,API-013,API-014,API-015,AUTH-007] [TC:TC-010,TC-015,TC-017] (~25m, ~5k tok, human 1h)
- [x] EPI-ROUTE-QA-003 [P] `mobile/tests/router-collect.test.ts` (temp dir): row shape, pending→finish edited/manual, expiry leaves accepted null, cap trims oldest + counts, unwritable file records once and routing survives. [CT:EPI-ROUTE-CT-002] [BH:DATA-004,DATA-005,DATA-006,INT-010] [TC:TC-006,TC-007,TC-008,TC-009] (~25m, ~5k tok, human 1h)
- [x] EPI-ROUTE-QA-004 [P] Regression gate: full `bun test mobile/tests` with `EM_ROUTER_URL` on a closed port — all pre-existing suites pass (SC-003); plus harness check: `shown`+`text`+`proposed` of one collected row deserialize as a replay case (INT-010). [BH:INT-008,INT-010] [TC:TC-019] (~20m, ~4k tok, human 0.5h)

**Phase estimate**: 4 tasks, ~95m AI, ~19k tokens, human 3.5h

## Dependencies & order

BE-001 ∥ BE-002 → BE-003 (needs both) → FE-001 (∥ BE-003, contract frozen) → FE-002 (needs BE-003+FE-001) → FE-003 (needs FE-002) → FE-004, INFRA-001 anytime → QA-001/002/003 with their subjects, QA-004 last.

## Totals

12 tasks, 7 parallelizable, ~257m AI, ~51.5k tokens implementation, human ~10.6h + pipeline overhead ~45k.

**Import**: after saving, `em import-tasks 008-steward-router-live` (or the dashboard Import button).
