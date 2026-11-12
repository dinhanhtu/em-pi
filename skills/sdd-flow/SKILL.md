---
name: sdd-flow
description: Flow-layer gate for SDD — runs em flow tools to enforce step traceability, block OPEN-step implementation, and surface structural probes before spec/implement
tags: [sdd, flow, gate, traceability]
---

**Goal:** every mapped step anchored, every FR Hop-0 backed, all critical probes answered before writing spec or implementing.

## Invariants

- Never implement a step tagged `[OPEN]`; Stop hook blocks, but verify manually before starting tasks.
- Never write an FR citing a step ID that does not exist in FlowDoc; `em flow check` flags this as `❌ FR UNBACKED`.

## Interaction with sdd-feature

If `specs/flows/*/flow-map.json` exists for the slug, inject its step list and open_questions as extra input to sdd-feature Step 1 (sdd-specify) and Step 4b (sdd-trace-audit gains Hop-0 check); when no flow-map mentions the slug, treat flow layer as N/A and continue without it.

## Workflow

1. `em flow brief <slug>` — load step context (IDs, boundaries, branch paths, open questions); never read the full flow doc directly.
2. `em flow probe <slug>` — write `specs/<slug>/probes.md`; answer every critical probe before proceeding.
3. `em flow check <slug>` — runs Hop-0 forward/backward, [OPEN] guard, and probe check; exit 1 means stop, fix the reported error, and re-run before continuing.
