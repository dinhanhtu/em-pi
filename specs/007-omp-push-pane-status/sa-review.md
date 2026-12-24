# SA Review — 007-omp-push-pane-status

- **Date**: 2026-12-25
- **Reviewer**: SA Gate (automated)
- **Status**: PASS WITH WARNINGS

## Architecture Alignment

### Layer Boundaries
✅ No violations found. Producers (agents) talk HTTP to the route layer; hint logic is a new BL
module (`pane-status.ts`); clients only consume the existing stream container. No client reaches
into server internals, no layer skips.

### Coupling
- `COUPLING: watch.ts → pane-status.ts` (read-only freshness check) and `server.ts → pane-status.ts`
  (note/prune) — acceptable: one store, two consumers, no cycle (pane-status imports nothing from
  them). Mitigated in plan by keeping the store pure (no hub, no fetch).
- `COUPLING: web hooks.ts wake-key` couples the poll primitive to the SSE dispatcher; single
  module-level listener list, documented in CT-002 client matrix — low risk.

### Architecture Fit
`docs/architecture.json`/`architecture.html` do not exist in this repo (noted, not fabricated;
same state as 006). Plan reuses the containers that do exist in code: routes / EventHub / watcher /
extension chain / hook.

### Pattern Consistency
✅ APPLY (observer via existing EventHub, TTL cache-aside hints), REUSE (kick debounce), AVOID
(God Object — logic isolated; premature generalization — no web event-bus abstraction) all match
codebase conventions (`APPROVAL_SETTLE_MS`-style constants, thin handlers in routes.ts).

## NFR Coverage

| Category | Status | Notes |
|---|---|---|
| Performance | COVERED | ≤500 ms push path, sync fan-out, no I/O in request |
| Load | COVERED | 30 s net + skip-fresh reads quantified in SC-002/003 |
| Security | COVERED | token + isDirect + clamps; enum-only payloads (FR-009, DATA-003) |
| Reliability | COVERED | zero-push fallback = today (BL-011); reconnect + safety net |
| Compatibility | COVERED | kind-less frames = notif; Android ignores new kinds |
| Observability | PARTIAL | spec requires usage counters; plan mentions them but File Changes has no home for the counter — fold into tasks (route count via existing usage-event machinery) |
| Maintainability | COVERED | pane-status.ts ~90 lines; ≤200-line rule checked in constitution section |
| Data integrity | N/A | transient in-memory hints only, no schema |

## Issues

### Blocking (must fix before tasks)
None.

### Warnings (fix before implement)
1. Add an explicit task for counting `/api/pane-status` in the usage/observability surface
   (SC-002 measurement depends on it).
2. `docs/architecture.json` is stale/absent repo-wide — updating the C4 model is a repo-level
   follow-up, not this feature's blocker.

## ADR
ADR-001 created at `docs/decisions/ADR-001.md` — typed SSE frames over the existing EventHub
instead of WebSocket / Cloudflare relay (new cross-layer contract + non-obvious choice per
Complexity Tracking).
