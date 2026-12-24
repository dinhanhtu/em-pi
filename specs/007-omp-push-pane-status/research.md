# Research — 007-omp-push-pane-status (Phase 0)

## Question
How should agent pane status changes travel omp/agy -> em-pi -> phone web / TUI / Android, with the
least new machinery, given the dashboard already exposes SSE and polls today?

## Options compared

| Option | Latency | New machinery | Compatibility risk | Verdict |
|---|---|---|---|---|
| A. Polling only (today) | ~3s scrape + client poll (~6s total) | none | none | baseline; too slow and wasteful on a metered tunnel |
| B. Extend the existing SSE `/api/events` with typed frames (kind: notif/pane/panes) | <0.5s push | ~2 small modules | old clients ignore unknown kinds (they already parse `data:` JSON) | **CHOSEN** |
| C. WebSocket (Bun `ws`) for state | <0.5s | new protocol, reconnect/auth/rpc semantics duplicated alongside SSE | Android/TUI/web all need a second live channel | rejected — bidirectional not needed; unidirectional server->client is the textbook SSE case (linkit.sh, blog.openreplay.com, customcodedwebsites.com) |
| D. Cloudflare Events / Worker fan-out | +hop | separate infra, OAuth, cost, second server | tunnel already delivers SSE fine | rejected in chat 2026-12-25; adds moving parts for zero gain |
| E. Server tails agy's jsonl ledger / omp session files | file-watch granularity | new tailer per agent | misses busy->idle on turns without file writes | rejected — direct POST from existing hook/recorder chains is simpler (D-1) |

## Libraries / docs checked
- No new dependencies: Bun `ServerWebSocket`/`EventStream` primitives suffice; existing
  `mobile/events.ts` hub (64 lines) is extended, not replaced.
- Web-standard consensus confirms SSE for dashboards/notifications (server -> client only, built-in
  reconnect via `retry:`, works through HTTP proxies — important because our stream goes through
  cloudflared and we already observed tunnel stream drops).

## Approach decision
B, with the poll demoted to a 30s safety net (clients must stay correct when the stream silently
dies — observed twice during testing), and the watcher keeping ask/approval authority (B-2) so a
wrong hook claim can never hide a gate.
