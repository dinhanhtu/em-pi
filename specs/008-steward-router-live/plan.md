---
artifact: plan
feature: 008-steward-router-live
feat_code: ROUTE
status: draft
spec_version: 2
created: 2026-12-25
updated: 2026-12-25
pipeline_version: 1.0.12
model: alibaba-token-plan/qwen3.8-flash
---
# Implementation Plan: Steward router live slice on the phone

## Summary

Add `POST /api/router` + `GET /api/router/status` (`mobile/router-routes.ts`) over a thin core
(`mobile/router.ts`) that snapshots the live world via the existing `gatherFacts`/`gatherDesk`
stores, calls the host llama-server through the unchanged harness serving path
(`model/steward/llama.ts askModel` with a 2.5 s abort-bound `post`), validates with
`parseDecision`, and returns a proposal — never an execution. The web StewardTalk box (the paneless
message input) gains a Route step: proposal cards render on the existing steward sends UI, and
Confirm runs today's manual action for the named target. Every attempt appends a harness-shaped
row to `model/data/live.jsonl` (gitignored, capped).

**Technical context**: Bun server, plain `Response.json` route handlers chained in
`mobile/route-chain.ts`; web is React (no router lib); the model contract is the repo's own
`model/steward/*` modules — no new dependency.

## Constitution Check

No `specs/constitution.md` (house style = 006/007); checked against `.em-sdd/code-quality.md` + AGENTS.md:

- [x] ≤ 200 lines/file — router core and routes are new small modules; StewardTalk wiring stays additive.
- [x] Tests for every change — logic + route + collection tests listed.
- [x] No refactor outside scope — no edits to `model/steward/llama.ts`, grammar, catalog, or the writer-model steward path.
- [x] Reuse over new convention — existing guards (`requireWrite`/`isAuthed`), handler-chain mount, confirm card UI, send/start routes.
- [x] Comments WHY only.

## Design Approach & Standards

- **Solution fit**: approach A from `research.md` (synchronous dashboard route over the harness's
  own serving contract). Deliberately NOT built: job polling, port proxy, in-process inference,
  chat-completions shim, on-device weights, TUI affordance, weekly replay loop.
- **Status codes** (contract CT-001): 200 `{ok:true,state,...}`; 400 empty/oversized text or bad
  JSON; 401 unauthenticated; 403 no write access; 409/`off(busy)` for the single-flight second tap
  (answered as 200 `state:"off", reason:"busy"` so clients never branch on transport errors);
  405 non-matching method. Never 5xx for a model problem — that is always `state:"off"`.

### Pattern evaluation

| Pattern / anti-pattern | Decision | Reason |
|---|---|---|
| Adapter (snapshot → World) | APPLY | the harness `World` shape is fixed by training; a small function maps live pane facts into it, nothing else learns from the dashboard |
| Circuit-breaker / TTL cache | APPLY, minimal | health probe cached with TTL answers "router off" without touching the port per open; recovery is the next TTL |
| Single-flight | APPLY | one in-flight llama call per dashboard (the port serves one slot) |
| God Object | AVOID | StewardTalk is already large: all new behavior lives in `router.ts`/`router-routes.ts` + a pure `routerLogic.ts`; the view only wires them |
| Premature generalization | AVOID | no generic "model gateway" abstraction — one host, one port, one decision schema |
| Magic numbers | AVOID | `ROUTE_BUDGET_MS`, `HEALTH_TTL_MS`, `LIVE_CAP_ROWS`, `SESSION_WINDOW_MS` named consts (mirrors `FRESH_MS` style) |

## Reuse Table

| Existing module / symbol | Reused for |
|---|---|
| `model/steward/llama.ts` `askModel(url, msg, w, ix, post)` | the whole serving call — injectable `post` carries the abort-bound fetch |
| `model/steward/grammar.ts` `grammarFor`, `prompt.ts` `buildShown` | prompt + output constraint, unchanged |
| `model/steward/decision.ts` `parseDecision`, `World`/`Decision` | validation and the response schema |
| `model/catalog/build.ts` (+ `retrieve.ts` `indexOf`) | the tools/skills/docs catalog shown to the model, built once, cached |
| `mobile/steward-facts.ts` `gatherFacts` / `steward-desk.ts` `gatherDesk` | live pane ids, status, last prompt, focus screen → `PanePic` list |
| `mobile/auth.ts` `requireWrite` / `isAuthed` | both new endpoints' access gates |
| `mobile/route-chain.ts` handler chain | mount point for `handleRouter` |
| `mobile/web/src/ui/StewardTalk.tsx` input + `StewardSends.tsx` card | the paneless box and its confirm rendering (UI-009) |
| existing send-to-pane / start-pane routes | Confirm execution, with revalidation (FR-006) |
| usage-event machinery (007's `pane-status` counter) | attempt/outcome counters |
| `.gitignore` model-data section (weights already excluded) | `model/data/live.jsonl` |

## Project Structure

```
mobile/router.ts                (new, ~140 lines: snapshot, budget, single-flight, collect)
mobile/router-routes.ts         (new, ~90 lines: the two endpoints)
mobile/web/src/routerLogic.ts   (new, ~70 lines: pure affordance/label/decision helpers)
mobile/web/src/ui/StewardTalk.tsx (mod: Route step wiring only)
model/data/live.jsonl           (runtime, gitignored)
specs/008-steward-router-live/  (this feature's artifacts)
mobile/tests/router-logic.test.ts / router-routes.test.ts (new)
```

## File Changes

- **CREATE `mobile/router.ts`**: `routeOnce(text, deps)` → builds `World` (panes from `gatherFacts`
  mapped to `PanePic` — id/project/agent/status/prompt, focus screen per `focusPane` rule; projects =
  startable folders; docs = openable titles; catalog cached with TTL), calls `askModel` with an
  abort-bound `post` at `ROUTE_BUDGET_MS` (default `http://127.0.0.1:11436`, env
  `EM_ROUTER_URL` override), `parseDecision`s the answer, maps decisions to
  `{state, label, action, args}`; module-level single-flight promise; `appendLive(row)` + cap trim;
  `routerStatus()` TTL health probe with `{up,lastError,p50Ms,lastAt}`.
- **CREATE `mobile/router-routes.ts`**: `handleRouter(req,url,token)` for
  `POST /api/router` (requireWrite; text trim + 600-char clamp to match `MESSAGE_CHARS`; 400 on empty;
  delegate to `routeOnce`; always 200 with state) and `GET /api/router/status` (isAuthed).
- **MODIFY `mobile/route-chain.ts`**: add `handleRouter` to the chain.
- **CREATE `mobile/web/src/routerLogic.ts`**: pure functions — `showRoute(status, paneChosen)`,
  `proposalLabel(decision)`, `confirmBody(decision)`; unit-tested without DOM.
- **MODIFY `mobile/web/src/ui/StewardTalk.tsx`**: when no pane target is implied and
  `showRoute` says so, a Route chip beside send posts `/api/router`, renders `state:"proposed"` as
  a StewardSends-shaped card with single Confirm/Cancel; Confirm first revalidates (refetch panes,
  check id) then runs the existing send/start/open path; `none`/`off` show the muted one-liner.
- **MODIFY `.gitignore`**: `model/data/live.jsonl`.
- **CREATE tests**: `router-logic.test.ts` (label/affordance/stale-target), `router-routes.test.ts`
  (gates, 400s, busy single-flight, timeout→off, row append against a temp dir, unknown-id reject)
  with a stubbed `post`.

## Data Flow

1. Person types in StewardTalk box → tap Route → `POST /api/router {text}` (token).
2. `routeOnce`: snapshot World → `buildShown`+`grammarFor` → llama `/completion` (budget) →
   `parseDecision` → proposal | none | off; row pending.
3. Client renders card; Confirm → revalidate ids → existing send/start/call/show route → row
   completed (`accepted`, `edited`).
4. Cancel/discard or manual send within `SESSION_WINDOW_MS` → row finished accordingly.
5. Status view polls `GET /api/router/status` (cached probe) → affordance visibility + health line.

## Edge/rollout notes

- Off by default until a health probe says up — merging the code changes nothing on the phone while
  `llama-router.service` is stopped (SC-003's zero regression).
- Collection cap starts at 20 000 rows; trim is counted as a usage event (DATA-006).
- The 35 % seed-set caveat ships visible: the card never executes without Confirm; first-week
  success criterion SC-004 audits every accepted row against the usage log.
- Two dashboards sharing one host port: both may route; rows carry `port` (edge case in spec).

## Complexity Tracking

- Decision→action mapping lives client-side (routerLogic) instead of a server-side "execute"
  endpoint: a server executor would duplicate every action route with a new bypass surface; rejected.
- `askModel` unchanged: budget via injected `post` rather than a new `signal` parameter, so the
  harness stays bit-identical to training-time serving.

## Dependencies

- None new (Bun + existing modules). Host prerequisite `llama-router.service` already running;
  installing it is out of scope (assumption in spec).
- Ordering: router.ts + routes + tests → route-chain mount → web wiring → collection cap → status UI.

Data model: none (no DB schema; the collection row shape is frozen in contract CT-002)
Contracts: see contracts/ (CT-001 router endpoints, CT-002 live.jsonl row)
