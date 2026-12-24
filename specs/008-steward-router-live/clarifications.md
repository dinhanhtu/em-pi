# Clarifications — Steward router live slice on the phone

**Status:** RESOLVED — all 4 items answered 2026-12-25 (owner approved the recommendations)
**Generated:** 2026-12-25
**Sources reviewed:** docs/input/steward-router-live.md, docs/input/steward-model.md,
model/steward/llama.ts, model/steward/grammar.ts, model/steward/decision.ts, mobile/steward.ts,
mobile/web/src/ui/Composer.tsx, mobile/monitor-routes.ts

Lane (triage): **M/L** — new server route + world snapshot glue + a phone UI affordance + a
collection format + degradation paths (~250 lines, 8+ files). The XS/S caps (≤40 lines, ≤3 files)
are exceeded by the route and the UI together; the heavier lane wins by rule.

## How to use this file

For each row: answer in **Your answer**, flip ⬜ to ✅ (confirmed as-is) or ❌ (corrected).
Re-run `/sdd-clarify` when all rows are resolved.

## B — Ambiguous Requirements

| # | Source | The text says | Possible interpretations | Your answer | Status |
|---|--------|---------------|--------------------------|-------------|--------|
| B-1 | input doc §Scope | "when the send box has no explicit pane, offer 'ask the router'" | (1) the global composer on the panes list only / (2) also inside an open pane's chat, where routing would mean "move this elsewhere" | (1) only — an open pane already has its target; the router is for messages without one | ✅ |
| B-2 | input doc §Scope | "slow (> 1.5 s)" | (1) hard client-visible budget: over it → "router off" note, answer discarded / (2) keep answering late into the UI | (1) — a late proposal competes with a message the person has already retyped | ✅ |

## C — Architecture Decisions

| # | Decision needed | Options | Recommendation | Your answer | Status |
|---|----------------|---------|----------------|-------------|--------|
| C-1 | Who starts and keeps llama-server :11436 alive | (1) em-pi spawns/kills it with the dashboard / (2) a host service (systemd user unit) owns it; em-pi only probes health and degrades when down | (2) — the weights are 92 MB out of git and the model is shared with the harness; one supervisor, no double-start, and the dashboard stays restartable without touching the model | ✅ |
| C-2 | What the slice collects as training rows | (1) `{ts, text, shown, proposed, accepted, edited}` per interaction to `model/data/live.jsonl` only / (2) also auto-replay weekly through the harness into a report | (1) for this slice — collection first; the replay loop is the next feature once rows exist | ✅ |

## D — Visual / UI observations

| # | What looks unclear | What I need | Your answer | Status |
|---|--------------------|-------------|-------------|--------|
| D-1 | The proposal card between typing and Confirm | Is it a new card type or reuse of the steward `sends` confirmation UI (text + single Confirm/Cancel)? | Reuse the steward confirm card — same gate, same look, one less component | ✅ |
