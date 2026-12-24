# Push pane status from omp and agy to the clients instead of polling

## Problem
Pane state (busy, idle, asking, done) travels by polling today. The server re-lists every pane and
re-scrapes every agent screen every ~3s (`watch.ts pollOnce`, `idleEveryMs()`), and after that each
client still polls its data endpoints to see the change (`usePoll` on the web, the tick loop in
`mobile/tui/app.ts`). The `/api/events` SSE stream already reaches the phone, the TUI and the Android
app, but carries notification payloads only — never state. Result: up to 3s+3s of staleness per hop,
constant traffic on a metered tunnel, and the visible "the phone lags the PC" complaint.

## Goal
omp and agy push what they already know; em-pi broadcasts it; clients refresh on the event, not the clock.
Two changes on the server, one per agent side, small ones per client.

## Design

### 1. Agents -> server: a status event route
- New `POST /api/pane-status` (next to `/api/notify` in `routes.ts:183`): same guards — write token,
  `isDirect` (loopback only, hooks run on this machine). Body:
  `{ paneId?, session?, status: "busy"|"idle"|"attention", runStart?, lastPrompt?, source: "hook" }`.
- omp producer: its own hook/statusline config (the pattern exists: the Stop hook already posts
  `/api/notify`). A hook fires on turn start/end/ask, so the server learns the transition without
  reading the screen.
- agy producer: the statusline chain already installed for em-pi context-fill (agy runs it every
  turn, so it posts `{status, paneId}` the same way). agy has no session-file ask channel, so its
  ask/approval detection stays screen-based in `pollOnce`; its push carries busy/idle only.
- The route stores the hint into a per-pane cache (`status.ts` already infers status; this becomes a
  second, cheaper source of the same value) and returns 202-style `{ok:true}`. Unparseable or
  oversized fields are clamped exactly like `/api/notify` does (`str(body.x, N)`).

### 2. Server -> clients: typed SSE events
- `events.ts` publishes today only `PushPayload`. Change the stream line format to
  `event: <kind>` + `data: {...}`, kinds: `notif` (today's payload, unchanged shape), `pane`
  (`{paneId, status}`), `panes` (`{rev}` bumped whenever the list itself changed — new/closed pane).
- Publish `pane` from the `/api/pane-status` route and from `pollOnce` when a pane's inferred status
  actually flipped (hash change already computes this); publish `panes` where panes are created or
  closed today (the mutation routes know).
- Old clients keep working: they parse `data:` only, so a `pane` event is just an unknown JSON shape
  they ignore (TUI `watch()` already swallows non-notification shapes), and `notif` payloads are
  identical to today's.

### 3. Clients refresh on the event
- Web: `usePoll` gains an optional `wake: () => AsyncIterable` (or simpler: a module-level
  "event bus" the SSE handler feeds). A `pane`/`panes` event for a URL the view is polling refetches
  that URL immediately and restarts its interval, so the interval becomes a slow safety net
  (e.g. 20-30s instead of the current fast poll).
- TUI: `tui.ts` already opens `/api/events` through `api.watch()`. On `panes`/`pane`, wake the tick
  loop so the next single list read runs now instead of on the timer.
- Android: `EventService` keeps the same SSE; pane events are ignored there for now (its native
  notifications come from `notif`). No app change in v1.

### 4. Watcher stays as ground truth, degrades gracefully
- A pane whose hook status is younger than ~10s is skipped by `pollOnce`'s screen read (the
  expensive part: `captureTarget`/`capturePane` per pane) unless the hash-based tracker already
  flagged it. When hooks go missing (older omp, crashed hook, non-omp agent) the current cadence
  resumes — mirrors how `idleEveryMs()` already slows down when the rex event stream is up.

## Constraints
- Never trust a pushed status to answer gates/approvals: asks and approvals still need the screen or
  the session file, so `pollOnce` keeps its ask/approval checks; hooks only carry busy/idle/attention
  and the list-change hints.
- SSE through cloudflared drops (seen twice while testing: streams close on their own, QUIC
  outages): the client safety-net poll must stay, and hub publishes must never block a request when
  a stream is slow (`EventHub.publish` is sync — keep it cheap).
- Keep files under 200 lines: `pane-status` handling goes in `notify.ts`/`routes.ts` pieces or a new
  small module; tests extend `mobile/tests/`.
- Multi-tenant guard: an event carries only ids/status, no transcript text (privacy parity with the
  notification payloads).

## Rough scope
- Server: `routes.ts` (+~25 lines), `events.ts` (+typed publish, ~15), `watch.ts` (+skip-fresh, ~10),
  a small `pane-status.ts` cache (~40).
- Agent config: hook/statusline POST in the omp launcher template this repo owns, plus the agy
  statusline recorder chain.
- Web: `usePoll` wake plumbing (~30). TUI: wake on event (~10).
- Tests: route guards, typed SSE frames, wake-refetch in a fake client, skip-fresh in `pollOnce`.

## Verification
- Latency: toggle a pane busy->idle from a hook and measure phone-side update (<1s target vs ~6s today).
- Load: count `/api/panes` requests per minute before/after via the existing usage events.
- Fallback: kill the hook feed (or run an agent without hooks) and confirm cadence returns to today's.
