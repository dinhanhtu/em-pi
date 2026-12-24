---
artifact: sa-review
feature: 008-steward-router-live
feat_code: ROUTE
status: done
spec_version: 1
created: 2026-12-25
updated: 2026-12-25
pipeline_version: 1.0.12
model: qwen3.8-flash
---
# SA Review — 008-steward-router-live

**Inputs**: spec.md, plan.md, contracts/ (CT-001, CT-002). `docs/architecture.json`/`.html` absent in
this repo — review based on plan.md + codebase conventions (noted, not a blocker).

## Architecture alignment

- **Layers**: UI (StewardTalk chip + card) → BL (router.ts) → serving adapter (model/steward/llama.ts,
  unmodified) → external host service. Execution never crosses into the BL layer: Confirm rides
  existing action routes from the client. No boundary violation.
- **COUPLING: mobile/router.ts → model/steward/{llama,decision,grammar,prompt,retrieve} +
  model/catalog/build** — one-directional, exactly the harness's own imports; acceptable: the model
  code is in-repo and the training contract is the interface. No cycle (model/ imports nothing from mobile/).
- **Reuse Table vs reality**: every listed symbol exists and is exported (`askModel`'s 5th `post`
  param confirmed at model/steward/llama.ts:13; `gatherFacts`/`gatherDesk`, `requireWrite`/`isAuthed`,
  route-chain handler pattern verified). No invented reuse.
- **Patterns**: Adapter / TTL-cache / single-flight consistent between Design Approach and File
  Changes; God Object guarded (StewardTalk wiring only).

## NFR coverage

| NFR | Rating | Evidence in plan |
|---|---|---|
| Performance | COVERED | 2.5 s abort budget, injected-signal `post`, p50 claim from harness measurements |
| Load | COVERED | single-flight per dashboard, TTL health probe, no new timers |
| Reliability | COVERED | off-states for down/busy/timeout/reject; late answers discarded |
| Security | COVERED | requireWrite gate, no execution at proposal time, ids validated against snapshot |
| Privacy | COVERED | live.jsonl never served; status returns count only; 0600 mode in CT-002 |
| Compatibility | COVERED | FR-011 zero-regression; affordance hidden while off |
| Observability | PARTIAL | usage-event counters listed, but the event *names* are not yet fixed (tasks carry this) |
| Maintainability | COVERED | ≤200-line new modules, tests per behavior |

## Findings

- **Blocking**: none.
- **Warnings**:
  1. Observability PARTIAL — name the counters during implementation (`router_attempt`,
     `router_proposed|none|off:<reason>`, `router_confirm`, `router_trim`).
  2. No architecture model in the repo to update; if `sdd-architecture` is ever run, `llama-router`
     belongs in the host container list.

## ADR decision

Signals found: new cross-layer contracts (CT-001/002), deviation-prone ownership call (who starts
the model server), Complexity Tracking holds a non-obvious choice (client-side confirm execution).
→ **ADR-002** generated (`docs/decisions/ADR-002.md`).

**Gate: PASS WITH WARNINGS** — continue to testcases/tasks.
