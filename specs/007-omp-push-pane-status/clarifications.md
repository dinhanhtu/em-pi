# Clarifications — Push pane status from omp and agy

**Status:** RESOLVED — all 8 items answered 2026-12-25 (owner approved the recommendations)
**Generated:** 2026-12-25
**Sources reviewed:** docs/input/omp-push-pane-status.md, mobile/watch.ts, mobile/events.ts,
mobile/routes.ts (/api/notify), extensions/em-mobile-notify.ts, mobile/tui/api.ts, mobile/web/src/hooks.ts

Lane (triage): **M/L** — new endpoint, SSE protocol change, server + two agent producers + two
clients (~150 lines, 8+ files). Classifier fast-path skipped: the scope estimate alone exceeds the
S lane; the heavier lane wins by rule.

## How to use this file

For each row: answer in **Your answer**, flip ⬜ to ✅ (confirmed as-is) or ❌ (corrected).
Re-run `/sdd-clarify` when all rows are resolved.

## B — Ambiguous Requirements

| # | Source | The text says | Possible interpretations | Your answer | Status |
|---|--------|---------------|--------------------------|-------------|--------|
| B-1 | input doc §3 | "the interval becomes a slow safety net (e.g. 20-30s instead of the current fast poll)" | (1) one fixed number for web and TUI while SSE is connected / (2) per-client tuning | One fixed number: 30s while SSE is connected | ✅ |
| B-2 | input doc §4 | "A pane whose hook status is younger than ~10s is skipped by pollOnce's screen read" | (1) skip only the status re-derivation; ask/approval checks still run every poll / (2) skip the whole per-pane block (cheaper, but a missed ask waits for the freshness window to lapse) | (1) — ask/approval checks stay every poll | ✅ |

## C — Architecture Decisions

| # | Decision needed | Options | Recommendation | Your answer | Status |
|---|----------------|---------|----------------|-------------|--------|
| C-1 | Do pushed statuses publish to clients immediately or only after the next confirming poll? | (1) publish now, poll confirms later / (2) publish only confirmed values | (1) — the phone feels instant; a wrong hook claim is corrected by the next poll within seconds | (1) | ✅ |
| C-2 | How do hooks know their pane id outside tmux ($TMUX_PANE is absent in pty and rex panes)? | (1) v1 covers tmux panes only, others keep polling / (2) em-pi injects EM_PI_PANE_ID into every pane it starts and the extensions post it | (2) — one env var at launch, covers all backends, $TMUX_PANE stays as the fallback for user-started agents | (2) | ✅ |
| C-3 | Android app in v1 | (1) ignore pane events, notifications only / (2) app also refreshes its list live | (1) — the app already wakes on notif events; live list refresh is a separate UX pass | (1) | ✅ |

## D — Solution / Technology Decisions

| # | Decision needed | Options | Recommendation | Your answer | Status |
|---|----------------|---------|----------------|-------------|--------|
| D-1 | agy producer mechanism | (1) the agy statusline recorder POSTs /api/pane-status directly / (2) server tails agy's jsonl ledger | (1) — reuses the existing recorder chain, no new watcher on the server | (1) | ✅ |
| D-2 | SSE frame shape | (1) keep one data: JSON and add a kind field (input doc suggested event: lines) / (2) use SSE event: <kind> | (1) — existing parsers (Android EventService, TUI watch) read data: only and already ignore unknown shapes; no client needs EventSource semantics | (1) | ✅ |

## E — Other

| # | Question / item | Context | Your answer | Status |
|---|----------------|---------|-------------|--------|
| E-1 | Do plain shell (non-agent) panes need push too? | The watcher today only reads agent panes; the list-change hint covers shell pane add/remove. Busy/idle for shells has no producer. | No — v1 agent panes only; list-change already covers shells | ✅ |

## Resolved Items

| # | Item | Resolution |
|---|------|------------|
